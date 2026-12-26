-- Approvals, class confirmation and pay from confirmed classes (010).
-- Run against a LOCAL database only. Everything is rolled back.
\set ON_ERROR_STOP on
\set QUIET on
begin;
create temp table t_ids (k text primary key, id uuid);
grant all on t_ids to authenticated, anon, service_role;
create or replace function pg_temp.id_of(k text) returns uuid language sql as $$ select id from t_ids where t_ids.k = id_of.k $$;
create or replace function pg_temp.ok(c boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(c, false) then raise exception 'APPROVALS TEST FAILED: %', msg; end if; raise notice 'ok: %', msg; end $$;
create or replace function pg_temp.must_fail(stmt text, want text, msg text) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then
    if position(lower(want) in lower(sqlerrm)) = 0 then raise exception 'APPROVALS TEST FAILED: % (got: %)', msg, sqlerrm; end if;
    raise notice 'ok: %', msg; return;
  end;
  raise exception 'APPROVALS TEST FAILED: % (it was allowed)', msg;
end $$;
create or replace function pg_temp.act_as(k text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.id_of(k), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

select pg_temp.ok((select count(*) from public.teacher_rates) = 0, 'no teacher rate is loaded by the migration');
insert into public.teacher_rates (starts_on, class_type, step, rate_aed) values ('2026-01-01', 'online', 1, 40), ('2026-01-01', 'online', 2, 45), ('2026-01-01', 'online', 3, 50);
insert into public.price_list (code, name, class_type, classes, price_aed, confirmed) values ('test-new', 'Not confirmed', 'online', 12, 1400, false);
insert into t_ids select k, gen_random_uuid() from unnest(array['owner', 'admin', 'sales', 'sales2']) k;
insert into auth.users (id, email, aud, role) select id, 'ap-' || k || '@test.local', 'authenticated', 'authenticated' from t_ids;
insert into public.staff (user_id, full_name, role) select id, 'AP ' || k, replace(k, '2', '') from t_ids;
insert into t_ids select 's_' || k, s.id from t_ids t join public.staff s on s.user_id = t.id;
with x as (insert into public.students (name, rep_id) values ('AP kid', pg_temp.id_of('s_sales')) returning id) insert into t_ids select 'st', id from x;
with x as (insert into public.teachers (name, status, iban) values ('AP teacher', 'active', 'AE1'), ('AP new', 'onboarding', null) returning id, status) insert into t_ids select case status when 'active' then 't' else 't2' end, id from x;
create or replace function pg_temp.last_approval() returns uuid language sql security definer as $$ select id from public.approvals where status = 'waiting' limit 1 $$;
-- the SQL that pays these classes
create or replace function pg_temp.pay_sql(amt numeric, variadic c text[]) returns text language sql as $$
  select format('select public.pay_classes(%L)', jsonb_build_object('teacher_id', pg_temp.id_of('t'), 'amount', amt, 'paid_on', '2026-12-26',
    'classes', (select jsonb_agg(pg_temp.id_of(x)) from unnest(c) x))) $$;

-- ---- discounts
select pg_temp.act_as('admin');
with x as (insert into public.enrolments (student_id, teacher_id, course, package_code, class_type, classes, agreed_fee, delivery_mode)
  values (pg_temp.id_of('st'), pg_temp.id_of('t'), 'AP course', 'online-english-1m', 'online', 12, 1200, 'online') returning id) insert into t_ids select 'e', id from x;
select pg_temp.ok(true, 'an admin can sell at the list price');
insert into public.enrolments (student_id, course, package_code, classes, agreed_fee, status) values (pg_temp.id_of('st'), 'AP half', 'online-english-1m', 6, 600, 'not_started');
select pg_temp.ok(true, 'and half the classes at half the price');
select pg_temp.must_fail(format($q$insert into public.enrolments (student_id, course, package_code, classes, agreed_fee) values (%L, 'x', 'online-english-1m', 12, 1100)$q$, pg_temp.id_of('st')), 'below the list price', 'a discount needs the owner');
select pg_temp.must_fail(format($q$insert into public.enrolments (student_id, course, agreed_fee) values (%L, 'x', 5000)$q$, pg_temp.id_of('st')), 'not from the price list', 'so does a price with no package');
select pg_temp.must_fail(format($q$insert into public.enrolments (student_id, course, package_code, classes, agreed_fee) values (%L, 'x', 'test-new', 12, 1400)$q$, pg_temp.id_of('st')), 'not from the price list', 'a price the owner has not confirmed is not a list price');
select pg_temp.must_fail(format('update public.enrolments set agreed_fee = 900 where id = %L', pg_temp.id_of('e')), 'below the list price', 'lowering the price later needs the owner too');
select pg_temp.must_fail(format('update public.students set agreed_fee = 1 where id = %L', pg_temp.id_of('st')), 'lower fee is a discount', 'the fee cannot be lowered on the student instead');
update public.enrolments set notes = 'fine' where id = pg_temp.id_of('e');
select pg_temp.must_fail(format($q$select public.request_approval('discount', 'enrolments', %L, '{"agreed_fee": 900}', ' ')$q$, pg_temp.id_of('e')), 'reason', 'a request needs a reason');
select public.request_approval('discount', 'enrolments', pg_temp.id_of('e'), '{"agreed_fee": 900, "classes": 12, "id": "x", "created_by": "x"}', 'Two children');
select pg_temp.ok((select payload = '{"agreed_fee": 900}' and before = '{"agreed_fee": 1200}' from public.approvals where id = pg_temp.last_approval()), 'the request holds only what changes');
select pg_temp.must_fail(format($q$select public.request_approval('discount', 'enrolments', %L, '{"agreed_fee": 800}', 'again')$q$, pg_temp.id_of('e')), 'already waiting', 'one open request for a record');
select pg_temp.must_fail(format('select public.decide_approval(%L, true)', pg_temp.last_approval()), 'only the owner', 'the person who asked cannot approve');
select pg_temp.must_fail($q$update public.approvals set status = 'approved'$q$, 'permission denied', 'nor change the request directly');
reset role; select pg_temp.act_as('sales');
select pg_temp.ok((select count(*) = 0 from public.approvals), 'sales cannot see requests');
select pg_temp.must_fail(format('select public.decide_approval(%L, true)', pg_temp.last_approval()), 'not found', 'or decide them');
reset role; select pg_temp.act_as('owner');
insert into t_ids values ('a1', pg_temp.last_approval());
select public.decide_approval(pg_temp.id_of('a1'), true);
select pg_temp.ok((select agreed_fee = 900 from public.enrolments where id = pg_temp.id_of('e')) and (select status = 'approved' from public.approvals where id = pg_temp.id_of('a1')), 'the owner approves and the price changes');
select pg_temp.must_fail(format('select public.decide_approval(%L, true)', pg_temp.id_of('a1')), 'already decided', 'only once');
reset role; select pg_temp.act_as('admin');
select public.request_approval('discount', 'enrolments', pg_temp.id_of('e'), '{"agreed_fee": 800}', 'more');
reset role; select pg_temp.act_as('owner');
update public.enrolments set agreed_fee = 1000 where id = pg_temp.id_of('e');
select pg_temp.must_fail(format('select public.decide_approval(%L, true)', pg_temp.last_approval()), 'changed after the request', 'an old request cannot overwrite a newer change');
select pg_temp.must_fail(format('select public.decide_approval(%L, false)', pg_temp.last_approval()), 'write why', 'a refusal needs a reason');
select public.decide_approval(pg_temp.last_approval(), false, 'No');
reset role;

-- ---- teachers
select pg_temp.act_as('admin');
select pg_temp.must_fail($q$insert into public.teachers (name, status) values ('AP x', 'active')$q$, 'approve a new teacher', 'an admin cannot add an active teacher');
insert into public.teachers (name, status) values ('AP y', 'onboarding');
select pg_temp.must_fail(format($q$update public.teachers set status = 'active' where id = %L$q$, pg_temp.id_of('t2')), 'approve this teacher', 'or activate one');
select pg_temp.must_fail(format('update public.teachers set rate_aed = 10 where id = %L', pg_temp.id_of('t')), 'pay rate', 'or change the pay rate');
select pg_temp.must_fail(format($q$update public.teachers set iban = 'AE2' where id = %L$q$, pg_temp.id_of('t')), 'bank details', 'or change the IBAN');
update public.teachers set iban = 'AE9' where id = pg_temp.id_of('t2');
select pg_temp.must_fail(format($q$update public.teachers set iban = 'AE8' where id = %L$q$, pg_temp.id_of('t2')), 'bank details', 'only the first IBAN of a new teacher is free');
select pg_temp.must_fail(format('update public.enrolments set teacher_id = %L where id = %L', pg_temp.id_of('t2'), pg_temp.id_of('e')), 'not an approved', 'a teacher who is not approved gets no students');
select public.request_approval('iban', 'teachers', pg_temp.id_of('t'), '{"iban": "AE2"}', 'New bank');
reset role; select pg_temp.act_as('owner');
select public.decide_approval(pg_temp.last_approval(), true);
select pg_temp.ok((select iban = 'AE2' from public.teachers where id = pg_temp.id_of('t')), 'the owner approves the new IBAN');
reset role;

-- ---- pay with and without a saved rate
create or replace function pg_temp.rate_for(ct text, unit text, own numeric, mins int) returns numeric language plpgsql as $$
declare tid uuid; eid uuid; begin
  insert into public.teachers (name, rate_aed, pay_unit) values ('AP rate', own, unit) returning id into tid;
  insert into public.enrolments (student_id, teacher_id, course, class_type, agreed_fee) values (pg_temp.id_of('st'), tid, 'AP rate', ct, 1200) returning id into eid;
  return public.class_rate(tid, eid, '2026-12-26', mins); end $$;
select pg_temp.ok(pg_temp.rate_for('home_1_6', 'class', 77, 60) = 77, 'with no saved rate the teacher keeps their own rate');
select pg_temp.ok(pg_temp.rate_for('home_1_6', 'hour', 60, 90) = 90, 'also when it is by the hour');
select pg_temp.ok(pg_temp.rate_for('online', 'class', 77, 60) = 40, 'a saved rate wins');
select pg_temp.ok(pg_temp.rate_for('home_1_6', 'course', 900, 60) is null, 'a rate for a whole course is never used for one class');

-- ---- classes
select pg_temp.act_as('sales');
select pg_temp.must_fail(format($q$insert into public.classes (enrolment_id, held_on, status) values (%L, '2026-12-01', 'confirmed')$q$, pg_temp.id_of('e')), 'confirmed by the parent', 'nobody can save a class as confirmed');
select pg_temp.must_fail(format($q$insert into public.classes (enrolment_id, held_on) values (%L, current_date + 30)$q$, pg_temp.id_of('e')), 'in the future', 'a future class is only planned');
insert into public.classes (enrolment_id, held_on, status) values (pg_temp.id_of('e'), current_date + 30, 'planned');
insert into public.classes (enrolment_id, held_on, minutes, client_confirmed, teacher_pay, notes) values (pg_temp.id_of('e'), '2026-12-26', 60, true, 999, 'c1'), (pg_temp.id_of('e'), '2026-12-26', 60, false, null, 'c2'), (pg_temp.id_of('e'), '2026-12-26', 60, false, null, 'c3');
select pg_temp.ok((select not client_confirmed and teacher_pay = 40 and teacher_id = pg_temp.id_of('t') and delivery_mode = 'online' from public.classes where notes = 'c1'), 'pay comes from the rates, whatever is typed');
insert into t_ids select notes, id from public.classes where notes in ('c1', 'c2', 'c3');
select pg_temp.must_fail(format($q$select public.confirm_classes(array[%L]::uuid[], 'x')$q$, pg_temp.id_of('c1')), 'only the owner', 'sales cannot confirm by hand');
create temp table tk as select public.class_link_create(pg_temp.id_of('e'), 'en') old, null::text cur;
update tk set cur = public.class_link_create(pg_temp.id_of('e'), 'ar');
grant select on tk to service_role;
select pg_temp.must_fail('select public.class_link_open((select cur from tk))', 'permission denied', 'only the website opens links');
reset role; select pg_temp.act_as('sales2');
select pg_temp.must_fail(format($q$select public.class_link_create(%L, 'en')$q$, pg_temp.id_of('e')), 'not found', 'another rep cannot make a link');
select pg_temp.ok((select count(*) = 0 from public.class_links), 'or see it');
reset role; select set_config('request.jwt.claims', '{"role":"service_role"}', true); set local role service_role;
select pg_temp.ok((select length(cur) = 64 and public.class_link_open(old) ->> 'state' = 'cancelled' and public.class_link_open(old) ->> 'course' is null from tk), 'a new link stops the old one');
select pg_temp.ok((select jsonb_array_length(public.class_link_open(cur) -> 'classes') = 4 and public.class_link_open(cur)::text !~* 'kid|teacher|AED|pay' from tk), 'the link shows the classes and no names or money');
select pg_temp.ok(public.class_link_open('x') is null, 'a wrong link shows nothing');
select pg_temp.ok((select public.class_link_answer(cur, pg_temp.id_of('c1'), true, null) from tk), 'the parent confirms a class');
select pg_temp.ok((select public.class_link_answer(cur, pg_temp.id_of('c2'), false, 'She was ill') from tk), 'and disputes another');
select pg_temp.ok((select not public.class_link_answer(old, pg_temp.id_of('c3'), true, null) from tk), 'an old link cannot answer');
select pg_temp.ok((select not public.class_link_answer(cur, pg_temp.id_of('c1'), false, null) from tk), 'a confirmed class cannot be disputed afterwards');
select pg_temp.ok((select not public.class_link_answer(cur, c.id, true, null) from tk, public.classes c where c.status = 'planned' and c.enrolment_id = pg_temp.id_of('e')), 'a planned class cannot be confirmed');
reset role;
select pg_temp.ok((select status = 'confirmed' and client_confirmed and confirmed_by = 'parent' from public.classes where notes = 'c1') and (select status = 'disputed' and parent_note = 'She was ill' from public.classes where notes = 'c2'), 'both are saved');
select pg_temp.act_as('admin');
select pg_temp.must_fail(format($q$update public.classes set status = 'done' where id = %L$q$, pg_temp.id_of('c1')), 'only the owner', 'an admin cannot undo a parent''s answer');
select pg_temp.must_fail(format($q$update public.classes set held_on = '2026-12-25' where id = %L$q$, pg_temp.id_of('c2')), 'only the owner', 'or move the class');
reset role; select pg_temp.act_as('owner');
select pg_temp.must_fail(format($q$select public.confirm_classes(array[%L]::uuid[], '')$q$, pg_temp.id_of('c2')), 'short note', 'the owner writes a note to confirm by hand');
update public.classes set teacher_pay = 60 where id = pg_temp.id_of('c2');
select public.confirm_classes(array[pg_temp.id_of('c2')], 'Spoke to the mother');
select pg_temp.ok((select status = 'confirmed' and confirmed_by = 'owner' and confirm_note = 'Spoke to the mother' and teacher_pay = 60 and not client_confirmed from public.classes where notes = 'c2'), 'the owner can confirm by hand and set another pay');

-- ---- paying teachers
select pg_temp.must_fail(format($q$insert into public.payouts (paid_on, type, payee, teacher_id, amount) values ('2026-12-26', 'teacher', 'x', %L, 40)$q$, pg_temp.id_of('t')), 'paid from confirmed classes', 'not even the owner can pay a teacher without confirmed classes');
select pg_temp.must_fail(pg_temp.pay_sql(40, 'c3'), 'not confirmed', 'an unconfirmed class cannot be paid');
select pg_temp.must_fail(pg_temp.pay_sql(41, 'c1'), 'changed to AED 40', 'the amount must be what the classes pay');
reset role; select pg_temp.act_as('admin');
select pg_temp.must_fail(pg_temp.pay_sql(40, 'c1'), 'owner has to approve', 'an admin asks first');
select public.request_approval('teacher_payout', 'classes', null, jsonb_build_object('teacher_id', pg_temp.id_of('t'), 'classes', jsonb_build_array(pg_temp.id_of('c1'), pg_temp.id_of('c2')), 'amount', 100, 'paid_on', '2026-12-26'), 'December');
reset role; select pg_temp.act_as('owner');
insert into t_ids values ('a2', pg_temp.last_approval());
insert into t_ids values ('out', public.decide_approval(pg_temp.id_of('a2'), true));
select pg_temp.ok((select amount = 100 and from_classes and payee = 'AP teacher' and enrolment_id = pg_temp.id_of('e') from public.payouts where id = pg_temp.id_of('out')) and (select count(*) = 2 from public.classes where payout_id = pg_temp.id_of('out')), 'approving makes one payout for both classes');
select pg_temp.must_fail(pg_temp.pay_sql(40, 'c1'), 'already paid', 'a class is never paid twice');
select pg_temp.must_fail(format($q$update public.classes set status = 'done' where id = %L$q$, pg_temp.id_of('c1')), 'already paid', 'a paid class is locked');
select pg_temp.must_fail(format('update public.payouts set amount = 90 where id = %L', pg_temp.id_of('out')), 'made from confirmed classes', 'the payout amount is locked too');
update public.payouts set void = true, void_reason = 'x' where id = pg_temp.id_of('out');
select pg_temp.ok((select count(*) = 2 from public.classes where notes in ('c1', 'c2') and payout_id is null and status = 'confirmed'), 'voiding the payout releases the classes');
select pg_temp.must_fail(format('update public.payouts set void = false where id = %L', pg_temp.id_of('out')), 'pay the classes again', 'and it cannot be restored');
reset role;

-- ---- other payouts
select pg_temp.act_as('admin');
select pg_temp.must_fail($q$insert into public.payouts (paid_on, type, payee, amount) values ('2026-12-26', 'refund', 'x', 1)$q$, 'choose the client payment', 'a refund names its payment');
insert into public.payouts (paid_on, type, payee, amount) values ('2026-12-26', 'other', 'AP rent', 1);
select pg_temp.must_fail($q$update public.payouts set type = 'teacher' where payee = 'AP rent'$q$, 'owner has to approve', 'a payout cannot be turned into teacher pay');
reset role;
insert into public.payouts (paid_on, type, payee, amount, external_ref) values ('2026-06-01', 'unconfirmed', 'To confirm', 5, 'OUT-AP1');
select pg_temp.act_as('admin');
update public.payouts set type = 'teacher', payee = 'AP teacher', teacher_id = pg_temp.id_of('t') where external_ref = 'OUT-AP1';
select pg_temp.ok((select type = 'teacher' from public.payouts where external_ref = 'OUT-AP1'), 'an old payout from the workbook can still be named');
rollback;
\echo 'approvals and classes: all passed'
