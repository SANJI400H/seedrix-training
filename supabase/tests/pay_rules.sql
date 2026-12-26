-- Pay rules (009). Run against a LOCAL database only. Everything is rolled back.
\set ON_ERROR_STOP on
\set QUIET on
begin;
create temp table t_ids (k text primary key, id uuid);
grant all on t_ids to authenticated, anon, service_role;
create or replace function pg_temp.id_of(k text) returns uuid language sql as $$ select id from t_ids where t_ids.k = id_of.k $$;
create or replace function pg_temp.ok(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c, false) then raise exception 'PAY RULES TEST FAILED: %', msg; end if; raise notice 'ok: %', msg; end $$;
create or replace function pg_temp.must_fail(stmt text, want text, msg text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then
    if position(lower(want) in lower(sqlerrm)) = 0 then raise exception 'PAY RULES TEST FAILED: % (got: %)', msg, sqlerrm; end if;
    raise notice 'ok: %', msg; return;
  end;
  raise exception 'PAY RULES TEST FAILED: % (it was allowed)', msg;
end $$;
create or replace function pg_temp.act_as(k text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id_of(k), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;
-- commission, academy, vat, fee
create or replace function pg_temp.split(k text) returns text language sql as $$
  select concat_ws('/', commission, academy, vat_amount, fee_amount, sales_pct) from public.client_payments where id = pg_temp.id_of(k) $$;
create or replace function pg_temp.pay(k text, st text, e text, d date, amt numeric, share numeric, m text default 'bank_transfer', st_type text default null) returns void language sql as $$
  with x as (insert into public.client_payments (paid_on, student_id, enrolment_id, amount, teacher_share, method, sale_type)
    values (d, pg_temp.id_of(st), pg_temp.id_of(e), amt, share, m, st_type) returning id)
  insert into t_ids select k, id from x $$;

select pg_temp.ok((select count(*) from public.teacher_rates) = 0, 'no teacher rate is loaded by the migration');
insert into public.teacher_rates (starts_on, class_type, step, rate_aed) values ('2026-01-01', 'online', 1, 40), ('2026-01-01', 'online', 2, 45), ('2026-01-01', 'online', 3, 50), ('2026-01-01', 'home_7_12', 3, 105);
insert into public.price_list (code, name, class_type, classes, price_aed, confirmed) values ('test-new', 'Not confirmed', 'online', 12, 1400, false);
insert into t_ids select k, gen_random_uuid() from unnest(array['owner', 'admin', 'sales']) k;
insert into auth.users (id, email, aud, role) select id, 'pr-' || k || '@test.local', 'authenticated', 'authenticated' from t_ids;
with x as (insert into public.staff (user_id, full_name, role) select id, 'PR ' || k, k from t_ids returning id, role) insert into t_ids select 's_' || role, id from x;
with x as (insert into public.clients (name, phone) values ('PR client', '+971500000077') returning id) insert into t_ids select 'client', id from x;
with x as (insert into public.students (name, agreed_fee, rep_id, client_id) values ('PR a', 1200, pg_temp.id_of('s_sales'), pg_temp.id_of('client')), ('PR b', 2400, pg_temp.id_of('s_sales'), null) returning id, name)
  insert into t_ids select case name when 'PR a' then 'st' else 'st2' end, id from x;
with x as (insert into public.teachers (name, rate_aed) values ('PR teacher', 99) returning id) insert into t_ids select 'teacher', id from x;
with x as (insert into public.enrolments (student_id, teacher_id, course, agreed_fee, start_date, class_type) values
  (pg_temp.id_of('st'), pg_temp.id_of('teacher'), 'PR one', 1200, '2027-01-05', 'online'), (pg_temp.id_of('st'), pg_temp.id_of('teacher'), 'PR two', 1200, '2027-02-05', 'online') returning id, course)
  insert into t_ids select case course when 'PR one' then 'e1' else 'e2' end, id from x;

-- ---- dates decide the rule
select pg_temp.pay('old', 'st2', null, '2026-06-01', 1000, 480);
select pg_temp.ok(pg_temp.split('old') = '416.00/104.00/0.00/0.00/80.00' and (select pay_rule_id is null and sale_type is null from public.client_payments where id = pg_temp.id_of('old')), 'a payment from before the rules keeps the old split');
select pg_temp.pay('new', 'st', 'e1', '2027-01-05', 600, 240);
select pg_temp.ok(pg_temp.split('new') = '108.00/252.00/0.00/0.00/30.00', 'a new client pays 30% of what is left after the teacher');
select pg_temp.pay('inst', 'st', 'e1', '2027-01-20', 600, 240);
select pg_temp.ok((select sale_type = 'new' from public.client_payments where id = pg_temp.id_of('inst')), 'the second instalment of a first course is still a new client');
select pg_temp.pay('ren', 'st', 'e2', '2027-02-05', 1200, 480);
select pg_temp.ok(pg_temp.split('ren') = '72.00/648.00/0.00/0.00/10.00', 'the next course is a renewal at 10%');
select pg_temp.pay('sib', 'st2', null, '2027-02-05', 100, 0);
select pg_temp.ok((select sale_type = 'new' from public.client_payments where id = pg_temp.id_of('sib')), 'with no course, paying off the first fee is still a new client');

-- ---- who may change what
select pg_temp.act_as('sales');
select pg_temp.must_fail(format('update public.client_payments set sale_type = %L where id = %L', 'new', pg_temp.id_of('ren')), 'only the owner or an admin', 'sales cannot change new or renewal');
select pg_temp.must_fail(format('update public.client_payments set fee_actual = 5 where id = %L', pg_temp.id_of('ren')), 'only the owner or an admin', 'sales cannot enter the fee');
select pg_temp.must_fail($q$insert into public.pay_rules (starts_on, new_pct, renewal_pct) values ('2027-01-01', 90, 90)$q$, 'row-level security', 'sales cannot change the rules');
select pg_temp.ok((select count(*) from public.teacher_rates) = 0, 'sales cannot see teacher rates');
select pg_temp.ok((select count(*) from public.teacher_steps('2027-01-01')) = 0, 'or teacher steps');
select pg_temp.pay('sneaky', 'st', 'e2', '2027-02-06', 10, 0, 'bank_transfer', 'new');
select pg_temp.ok((select sale_type = 'renewal' from public.client_payments where id = pg_temp.id_of('sneaky')), 'sales cannot pick new when recording a payment');
reset role;
select pg_temp.act_as('admin');
select pg_temp.must_fail($q$insert into public.pay_rules (starts_on, new_pct, renewal_pct) values ('2027-01-01', 90, 90)$q$, 'row-level security', 'an admin cannot change the rules');
select pg_temp.must_fail($q$insert into public.teacher_rates (starts_on, class_type, step, rate_aed) values ('2027-01-01', 'online', 1, 1)$q$, 'row-level security', 'an admin cannot change teacher rates');
do $$ declare n int; begin update public.price_list set confirmed = true where code = 'test-new'; get diagnostics n = row_count; perform pg_temp.ok(n = 0, 'an admin cannot confirm a price'); end $$;
update public.client_payments set sale_type = 'new' where id = pg_temp.id_of('ren');
select pg_temp.ok(pg_temp.split('ren') = '216.00/504.00/0.00/0.00/30.00', 'an admin can correct new or renewal and the split follows');
select pg_temp.ok(exists (select 1 from public.audit_log where row_id::text = pg_temp.id_of('ren')::text and actor = pg_temp.id_of('admin')), 'and it is in the activity log');
update public.client_payments set sale_type = 'renewal' where id = pg_temp.id_of('ren');
reset role;

-- ---- a new rule never changes saved payments
select pg_temp.act_as('owner');
insert into public.pay_rules (starts_on, new_pct, renewal_pct, card_fee_pct, card_fee_fixed) values ('2027-03-01', 20, 5, 2.5, 1);
select pg_temp.must_fail('update public.pay_rules set new_pct = 50', 'permission denied', 'a saved rule cannot be edited, only followed by a new one');
update public.settings set vat_enabled = true, trn = '100000000000003', vat_rate = 5;
reset role;
update public.client_payments set note = 'typo', amount = 600 where id = pg_temp.id_of('new');
select pg_temp.ok(pg_temp.split('new') = '108.00/252.00/0.00/0.00/30.00', 'a saved payment keeps its rate and no VAT after the rules and VAT change');
update public.client_payments set note = 'typo' where id = pg_temp.id_of('old');
select pg_temp.ok(pg_temp.split('old') = '416.00/104.00/0.00/0.00/80.00', 'so does an old one');

-- ---- VAT and card fee come off before commission
select pg_temp.pay('card', 'st', 'e2', '2027-03-02', 1050, 400, 'card', 'renewal');
-- 1050 - 50 VAT - 400 teacher - 27.25 fee = 572.75, 5% = 28.64
select pg_temp.ok(pg_temp.split('card') = '28.64/544.11/50.00/27.25/5.00', 'VAT and the estimated fee come off first');
update public.client_payments set fee_actual = 20 where id = pg_temp.id_of('card');
select pg_temp.ok(pg_temp.split('card') = '29.00/551.00/50.00/20.00/5.00', 'the real fee replaces the estimate');
select pg_temp.must_fail(format('update public.client_payments set fee_actual = 9999 where id = %L', pg_temp.id_of('card')), 'fee_check', 'the fee cannot be more than the payment');
select pg_temp.pay('loss', 'st', 'e2', '2027-03-03', 100, 100, 'card', 'renewal');
select pg_temp.ok((select commission = 0 and academy < 0 and academy + commission + teacher_share + vat_amount + fee_amount = amount from public.client_payments where id = pg_temp.id_of('loss')), 'commission never goes below zero');

-- ---- commission needs the bank, refunds take it back
select pg_temp.act_as('admin');
select pg_temp.must_fail(format($q$insert into public.payouts (paid_on, type, payee, amount, client_payment_id) values ('2027-03-05', 'commission', 'x', 10, %L)$q$, pg_temp.id_of('card')), 'not matched to the bank', 'no commission before the bank match');
select pg_temp.must_fail($q$insert into public.payouts (paid_on, type, payee, amount) values ('2027-03-05', 'commission', 'x', 10)$q$, 'choose the client payment', 'commission must name its payment');
select pg_temp.must_fail($q$insert into public.payouts (paid_on, type, payee, amount) values ('2027-03-05', 'refund', 'x', 10)$q$, 'choose the client payment', 'so must a refund');
reset role;
insert into public.bank_matches (client_payment_id, matched_amount, manual_date, manual_amount) values (pg_temp.id_of('card'), 1000, '2027-03-04', 1000);
select pg_temp.must_fail(format($q$insert into public.payouts (paid_on, type, payee, amount, client_payment_id) values ('2027-03-05', 'commission', 'x', 10, %L)$q$, pg_temp.id_of('card')), 'not matched to the bank', 'a match for another amount is not enough');
update public.bank_matches set unmatched_at = now(), unmatch_reason = 'x' where client_payment_id = pg_temp.id_of('card');
insert into public.bank_matches (client_payment_id, matched_amount, manual_date, manual_amount) values (pg_temp.id_of('card'), 1050, '2027-03-04', 1050);
select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id_of('owner'), 'role', 'authenticated')::text, true);
insert into public.payouts (paid_on, type, payee, amount, client_payment_id) values ('2027-03-05', 'commission', 'PR rep', 29, pg_temp.id_of('card'));
select pg_temp.ok(true, 'commission can be paid once matched');
insert into public.payouts (paid_on, type, payee, amount, client_payment_id) values ('2027-03-06', 'refund', 'PR client', 525, pg_temp.id_of('card'));
select pg_temp.ok((select commission = 14.50 and commission_reversed = 14.50 and academy = 565.50 from public.client_payments where id = pg_temp.id_of('card')), 'half refunded, half the commission is taken back');
update public.payouts set void = true, void_reason = 'x' where payee = 'PR client';
select pg_temp.ok(pg_temp.split('card') = '29.00/551.00/50.00/20.00/5.00', 'voiding the refund gives it back');
insert into public.payouts (paid_on, type, payee, amount, client_payment_id) values ('2027-03-06', 'refund', 'PR client 2', 1050, pg_temp.id_of('card'));
select pg_temp.ok((select commission = 0 from public.client_payments where id = pg_temp.id_of('card')), 'a full refund takes all of it back');

-- ---- teacher steps
select pg_temp.ok(public.teacher_paying_students(pg_temp.id_of('teacher'), '2027-02-15') = 1, 'one paying student on 1 February, counted once');
select pg_temp.ok(public.teacher_paying_students(pg_temp.id_of('teacher'), '2027-01-31') = 0, 'none on 1 January, before anyone paid');
do $$ declare i int; s uuid; e uuid; begin
  for i in 1..6 loop
    insert into public.students (name, agreed_fee) values ('PR s' || i, 100) returning id into s;
    insert into public.enrolments (student_id, teacher_id, course, agreed_fee, start_date) values (s, pg_temp.id_of('teacher'), 'x', 100, '2027-04-10') returning id into e;
    insert into public.client_payments (paid_on, student_id, enrolment_id, amount) values (case when i <= 2 then date '2027-04-10' else date '2027-05-10' end, s, e, 100);
  end loop;
end $$;
select pg_temp.ok(public.teacher_step(pg_temp.id_of('teacher'), '2027-05-20') = 2 and public.teacher_class_rate(pg_temp.id_of('teacher'), 'online', '2027-05-20') = 45, '3 paying students is step 2');
select pg_temp.ok(public.teacher_step(pg_temp.id_of('teacher'), '2027-06-20') = 3 and public.teacher_class_rate(pg_temp.id_of('teacher'), 'home_7_12', '2027-06-20') = 105, '7 paying students is step 3');
update public.enrolments set status = 'finished' where course = 'x';
select pg_temp.ok((select bool_and(ended_on is not null) from public.enrolments where course = 'x'), 'finishing a course saves the day it ended');
select pg_temp.ok((select count(*) = 1 from public.price_list where not confirmed) and (select not on_sale from public.price_list where code = 'online-language-3m'), 'no unapproved price is loaded and the 3,000 package is off sale');
rollback;
\echo 'pay rules: all passed'
