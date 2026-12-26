-- Import and permission tests for migration 006. Made-up data, rolled back at the end.
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/import_master.sql
\set ON_ERROR_STOP 1
begin;
create temp table u (k text primary key, id uuid default gen_random_uuid()); grant select on u to authenticated;
insert into u (k) values ('owner'), ('admin'), ('sales');
insert into auth.users (id, email, aud, role) select id, 'imp-' || k || '@test.local', 'authenticated', 'authenticated' from u;
insert into public.staff (user_id, full_name, role) select id, 'IMP' || k || ' Test', k from u;
create or replace function pg_temp.act(p text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from u where k = p), 'role', 'authenticated')::text, true); end $$;
create or replace function pg_temp.ok(b boolean, m text) returns void language plpgsql as $$ begin
  if not coalesce(b, false) then raise exception 'IMPORT TEST FAILED: %', m; end if; raise notice 'ok: %', m; end $$;
insert into public.bank_lines (booked_on, ref, amount) values ('2026-09-01', 'IMP-1', 300), ('2026-09-02', 'IMP-2', -550);
create temp table wb (p jsonb); grant select on wb to authenticated;
insert into wb values ('{
 "teachers":[{"external_ref":"TE-9001","name":"Imp Teacher","phone":"+971500009001","status":"active","owner_approved":true}],
 "clients":[{"external_ref":"CL-9001","name":"Imp Client","phone":"+971500009002","rep":"IMPsales"}],
 "students":[{"external_ref":"ST-9001","client_ref":"CL-9001"}],
 "enrolments":[{"external_ref":"EN-9001","client_ref":"CL-9001","teacher_ref":"TE-9001","rep":"IMPsales","course":"Test","agreed_fee":1000,"teacher_due":500,"commission_due":333.33,"status":"active"}],
 "client_payments":[{"external_ref":"PAY-9001","paid_on":"2026-09-01","enrolment_ref":"EN-9001","amount":300,"method":"bank_transfer","bank_ref":"IMP-1"},
   {"external_ref":"PAY-9002","paid_on":"2026-09-03","enrolment_ref":"EN-9001","amount":700,"method":"bank_transfer"},
   {"external_ref":"PAY-9003","paid_on":"2026-09-03","amount":5,"held":"no course"}],
 "payouts":[{"external_ref":"OUT-9001","paid_on":"2026-09-02","type":"teacher","enrolment_ref":"EN-9001","amount":150,"bank_ref":"IMP-2"},
   {"external_ref":"OUT-9002","paid_on":"2026-09-02","type":"unconfirmed","amount":400,"bank_ref":"IMP-2"}],
 "classes":[{"external_ref":"CLS-9001","enrolment_ref":"EN-9001","held_on":"2026-09-02","teacher_pay":50},{"external_ref":"CLS-9002","enrolment_ref":"EN-0000","held_on":"2026-09-02"}]
}');
create temp table rep (step text, r jsonb); grant all on rep to authenticated;

-- only the owner
select pg_temp.act('admin'); set local role authenticated;
do $$ begin perform public.import_master_workbook('{}', false, true); raise exception 'IMPORT TEST FAILED: admin imported';
exception when raise_exception then if sqlerrm like 'IMPORT%' then raise; end if; raise notice 'ok: admin cannot import'; end $$;
do $$ begin perform public.import_upsert('staff', null, '{"full_name":"x"}', true); raise exception 'IMPORT TEST FAILED: helper callable';
exception when insufficient_privilege then raise notice 'ok: import helpers cannot be called directly'; end $$;

select pg_temp.act('owner');
insert into rep select 'preview', public.import_master_workbook(p, false, false) from wb;
select pg_temp.ok(not exists (select 1 from public.clients where external_ref = 'CL-9001'), 'preview saves nothing');
insert into rep select 'commit', public.import_master_workbook(p, false, true) from wb;
select pg_temp.ok((select r from rep where step = 'preview') = (select r from rep where step = 'commit'), 'preview report equals the import report');
select pg_temp.ok((select sum(teacher_share) = 500 and sum(commission) = 333.33 and sum(academy) = 166.67 from public.client_payments where external_ref like 'PAY-900%'), 'old commission is kept to the fil across instalments');
select pg_temp.ok((select count(*) = 2 from public.client_payments where external_ref like 'PAY-900%'), 'held payment is not saved');
select pg_temp.ok((select count(*) = 3 from public.bank_matches m join public.bank_lines b on b.id = m.bank_line_id where b.ref like 'IMP-%'), 'one bank line split over two payouts is matched');
select pg_temp.ok((select agreed_fee = 1000 from public.students where external_ref = 'ST-9001'), 'student fee follows the enrolment');
select pg_temp.ok((select r::text like '%EN-0000 was not found%' from rep where step = 'commit'), 'class with an unknown enrolment is rejected');
insert into rep select 'again', public.import_master_workbook(p, false, true) from wb;
select pg_temp.ok(not exists (select 1 from rep, jsonb_array_elements(r) x where step = 'again' and x ->> 'action' in ('new', 'changed', 'different')), 'same file twice changes nothing');

-- the team identifies a payout; a CRM edit is not overwritten by default
update public.clients set name = 'Edited in CRM' where external_ref = 'CL-9001';
insert into rep select 'team', public.import_master_workbook(jsonb_set(jsonb_set(p, '{payouts,1}', '{"external_ref":"OUT-9002","paid_on":"2026-09-02","type":"teacher","payee":"Imp Teacher","enrolment_ref":"EN-9001","amount":350,"bank_ref":"IMP-2"}'), '{payouts,0,amount}', '150'), false, true) from wb;
select pg_temp.ok((select type = 'unconfirmed' from public.payouts where external_ref = 'OUT-9002'), 'a changed payout amount is refused');
insert into rep select 'team2', public.import_master_workbook(jsonb_set(p, '{payouts,1}', '{"external_ref":"OUT-9002","paid_on":"2026-09-02","type":"teacher","payee":"Imp Teacher","enrolment_ref":"EN-9001","amount":400,"bank_ref":"IMP-2","confirmed_by":"Tester"}'), false, true) from wb;
select pg_temp.ok((select type = 'teacher' and teacher_id is not null and confirmed_by = 'Tester' from public.payouts where external_ref = 'OUT-9002'), 'an unconfirmed payout can be identified');
select pg_temp.ok((select name = 'Edited in CRM' from public.clients where external_ref = 'CL-9001'), 'CRM edits are kept unless overwrite is chosen');
insert into rep select 'over', public.import_master_workbook(p, true, true) from wb;
select pg_temp.ok((select name = 'Imp Client' from public.clients where external_ref = 'CL-9001'), 'overwrite uses the workbook value');

-- normal payments still use the current commission %
insert into public.client_payments (paid_on, student_id, amount, teacher_share, commission_fixed) select '2026-10-01', id, 100, 50, 1 from public.students where external_ref = 'ST-9001';
select pg_temp.ok((select commission = round(50 * sales_pct / 100, 2) and commission_fixed is null and enrolment_id is not null and external_ref like 'PAY-C%' from public.client_payments where paid_on = '2026-10-01' and amount = 100 order by created_at desc limit 1), 'a fixed commission cannot be typed in; course is linked');
update public.client_payments set note = 'x' where external_ref = 'PAY-9001';
select pg_temp.ok((select commission_fixed is not null from public.client_payments where external_ref = 'PAY-9001'), 'editing a note keeps the old commission');

insert into rep select 'pending', public.import_master_workbook('{"enrolments":[{"external_ref":"EN-9002","client_ref":"CL-9001","course":"Unknown pay","agreed_fee":250,"status":"finished"}],"client_payments":[{"external_ref":"PAY-9004","paid_on":"2026-12-07","enrolment_ref":"EN-9002","amount":250,"method":"bank_transfer"}]}', false, true);
select pg_temp.ok((select teacher_share_pending and commission = 0 and academy = 0 from public.client_payments where external_ref = 'PAY-9004'), 'unknown teacher pay is loaded as teacher share needed');

-- approvals and sales permissions
select pg_temp.act('admin');
update public.teachers set owner_approved = false, notes = 'admin edit' where external_ref = 'TE-9001';
select pg_temp.ok((select owner_approved and notes = 'admin edit' from public.teachers where external_ref = 'TE-9001'), 'only the owner changes teacher approval');
select pg_temp.act('sales');
select pg_temp.ok((select count(*) = 1 from public.enrolments where rep_id is not null), 'sales sees only their own enrolments');
select pg_temp.ok((select count(*) = 0 from public.record_questions), 'sales cannot read the questions');
insert into public.classes (enrolment_id, held_on, teacher_pay) select id, '2026-09-05', 999 from public.enrolments where external_ref = 'EN-9001';
select pg_temp.ok((select teacher_pay is null from public.classes where held_on = '2026-09-05'), 'sales cannot set teacher pay on a class');
update public.enrolments set teacher_due = 1;
select pg_temp.ok((select teacher_due = 500 from public.enrolments where external_ref = 'EN-9001'), 'sales cannot edit an enrolment');
reset role;
rollback;
