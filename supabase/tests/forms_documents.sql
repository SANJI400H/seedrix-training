-- Student forms, teacher documents and permit tests for migration 011. Made-up data, rolled back at the end.
\set ON_ERROR_STOP 1
begin;
create temp table u (k text primary key, id uuid default gen_random_uuid()); grant select on u to authenticated, service_role;
insert into u (k) values ('owner'), ('admin'), ('sales'), ('sales2');
insert into auth.users (id, email, aud, role) select id, 'doc-' || k || '@test.local', 'authenticated', 'authenticated' from u;
insert into public.staff (user_id, full_name, role) select id, 'DOC ' || k, regexp_replace(k, '\d', '') from u;
create temp table f (k text primary key, id uuid, token text, out uuid); grant all on f to authenticated, service_role;
create or replace function pg_temp.act(p text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from u where k = p), 'role', 'authenticated')::text, true); end $$;
create or replace function pg_temp.ok(b boolean, m text) returns void language plpgsql as $$ begin
  if not coalesce(b, false) then raise exception 'FORMS TEST FAILED: %', m; end if; raise notice 'ok: %', m; end $$;
create or replace function pg_temp.fails(q text, m text) returns void language plpgsql as $$ begin
  begin execute q; exception when others then raise notice 'ok: % (%)', m, sqlerrm; return; end;
  raise exception 'FORMS TEST FAILED: %', m; end $$;

insert into public.clients (id, name, rep_id) select '11111111-1111-4111-8111-111111111111', 'Doc Parent', id from public.staff where full_name = 'DOC sales';
insert into public.clients (id, name, rep_id) select '22222222-2222-4222-8222-222222222222', 'Other Parent', id from public.staff where full_name = 'DOC sales2';

-- student forms
select pg_temp.act('sales'); set local role authenticated;
insert into f (k) values ('s'), ('t'), ('c');
with n as (insert into public.onboarding_forms (kind, recipient, rep_id, for_client_id) select 'student', 'Doc Parent', id, '11111111-1111-4111-8111-111111111111' from public.staff where full_name = 'DOC sales' returning id, token) update f set id = n.id, token = n.token from n where k = 's';
select pg_temp.fails($$insert into public.onboarding_forms (kind, recipient, rep_id, for_client_id) select 'student', 'x', id, '22222222-2222-4222-8222-222222222222' from public.staff where full_name = 'DOC sales'$$, 'a rep cannot make a student form for another rep''s client');
select pg_temp.fails($$insert into public.onboarding_forms (kind, recipient, rep_id) select 'student', 'x', id from public.staff where full_name = 'DOC sales'$$, 'a student form needs a client');
select pg_temp.act('admin');
with n as (insert into public.onboarding_forms (kind, recipient) values ('teacher', 'Doc Teacher') returning id, token) update f set id = n.id, token = n.token from n where k = 't';
with n as (insert into public.onboarding_forms (kind, recipient) values ('client', 'Doc Adult') returning id, token) update f set id = n.id, token = n.token from n where k = 'c';
reset role; set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.fails(format($q$select public.onboarding_submit(%L, jsonb_build_object('submitter_role', 'learner', 'students', jsonb_build_array(jsonb_build_object('name', 'Kid', 'date_of_birth', (current_date - interval '17 years')::date))), 'v2')$q$, (select token from f where k = 's')), 'under 18 cannot sign for themselves');
select pg_temp.fails(format($q$select public.onboarding_submit(%L, '{"submitter_role":"learner","students":[{"name":"Kid"}]}', 'v2')$q$, (select token from f where k = 's')), 'a learner must give a date of birth');
select pg_temp.fails(format($q$select public.onboarding_submit(%L, '{"submitter_role":"learner","students":[{"name":"A","date_of_birth":"1990-01-01"},{"name":"B","date_of_birth":"1991-01-01"}]}', 'v2')$q$, (select token from f where k = 's')), 'a learner cannot sign for someone else');
select pg_temp.ok((select public.onboarding_submit(token, '{"submitter_role":"guardian","marketing_ok":true,"emergency_contact":"Aunt","students":[{"name":"Doc Kid","grade":"5","subjects":"Maths","delivery_mode":"home","date_of_birth":"2016-02-03"}]}', 'v2') from f where k = 's'), 'a guardian can sign for a child');
select pg_temp.ok((select public.onboarding_submit(token, '{"name":"Doc Adult","phone":"+971500009001","submitter_role":"learner","marketing_ok":false,"students":[{"name":"Doc Adult","grade":"adult","subjects":"English","delivery_mode":"online","date_of_birth":"1990-02-03"}]}', 'v2') from f where k = 'c'), 'an adult learner can sign for themselves');

-- documents from the teacher's form
select pg_temp.ok((select public.onboarding_document_add(token, 'permit', 'f/1.pdf', 'application/pdf', 1000) and public.onboarding_document_add(token, 'permit', 'f/2.pdf', 'application/pdf', 1000) and public.onboarding_document_add(token, 'emirates_id', 'f/3.png', 'image/png', 1000) from f where k = 't'), 'the teacher adds files');
select pg_temp.ok((select public.onboarding_documents(token) = '{emirates_id,permit}' from f where k = 't'), 'a new file replaces the old one of its kind');
select pg_temp.ok((select not public.onboarding_document_add(token, 'permit', 'f/9.pdf', 'application/pdf', 1000) from f where k = 's'), 'only a teacher form takes files');
select pg_temp.ok((select array_agg(p) = '{f/1.pdf}' from public.teacher_documents_purge() p), 'the replaced file is due for deletion');
select pg_temp.ok((select count(*) = 0 from public.teacher_documents_purge('{f/1.pdf,f/3.png}')), 'and is marked deleted; a live file cannot be');
select pg_temp.fails($$select path from public.teacher_documents$$, 'the server cannot read paths without the log');
select public.onboarding_submit(token, '{"name":"Doc Teacher","phone":"+971500009002","permit_expires_on":"2020-01-01"}', 'v2') from f where k = 't';
select pg_temp.ok((select not public.onboarding_document_add(token, 'permit', 'f/8.pdf', 'application/pdf', 1000) from f where k = 't'), 'no files after the form is sent');
reset role;

select pg_temp.act('admin'); set local role authenticated;
update f set out = public.onboarding_accept(id) where k in ('s', 't', 'c');
select pg_temp.ok((select s.client_id = '11111111-1111-4111-8111-111111111111' and s.consent_signed and c.marketing_ok and c.marketing_version = 'v2' and c.marketing_ok_at is not null and c.name = 'Doc Parent' and not c.terms_accepted from public.students s join public.clients c on c.id = s.client_id where s.name = 'Doc Kid'), 'the student is added to the right client, whose details stay');
select pg_temp.ok((select not c.marketing_ok and c.marketing_ok_at is not null from public.clients c join f on f.out = c.id where k = 'c'), 'no marketing without a tick, and the answer is dated');
select pg_temp.ok((select count(*) = 2 from public.teacher_documents d join f on f.out = d.teacher_id where k = 't' and d.removed_at is null), 'documents move to the teacher');
select pg_temp.fails('select path from public.teacher_documents', 'even an admin cannot read a path without the log');
select pg_temp.ok((select public.teacher_document_open(d.id) = 'f/2.pdf' from public.teacher_documents d join f on f.out = d.teacher_id where k = 't' and kind = 'permit' and removed_at is null), 'an admin opens a document');
select pg_temp.ok((select count(*) = 1 and min(viewed_by::text) = (select id::text from u where k = 'admin') from public.teacher_document_views), 'and the view is logged');
select pg_temp.fails('delete from public.teacher_document_views', 'the view log cannot be deleted');
select pg_temp.ok(public.teacher_document_add((select out from f where k = 't'), 'good_conduct', 't/5.pdf', 'application/pdf', 2000) is not null, 'an admin adds a document');
select pg_temp.fails(format('select public.teacher_document_add(%L, ''other'', ''t/6.pdf'', ''application/pdf'', 1)', (select out from f where k = 't')), 'unknown kinds are refused');
select pg_temp.act('sales');
select pg_temp.ok((select count(*) = 0 from public.teacher_documents), 'sales see no documents');
select pg_temp.ok((select count(*) = 0 from public.teacher_document_views), 'or views');
select pg_temp.fails($$select public.teacher_document_open('00000000-0000-4000-8000-000000000000')$$, 'sales cannot open documents');
select pg_temp.fails(format('select public.teacher_document_add(%L, ''permit'', ''t/7.pdf'', ''application/pdf'', 1)', (select out from f where k = 't')), 'sales cannot add documents');
select pg_temp.fails('select * from public.permit_alerts_due()', 'staff cannot take the alerts');
reset role;
select pg_temp.ok(not exists (select 1 from public.audit_log where table_name = 'teacher_documents' and (coalesce(before::text, '') || after::text) ~ 'pdf"|f/2'  and (after ? 'path')), 'paths stay out of the activity log');

-- permits
select pg_temp.act('owner'); set local role authenticated;
update public.teachers set status = 'active' where id = (select out from f where k = 't');
select pg_temp.fails(format($q$update public.students set teacher_id = %L where name = 'Doc Kid'$q$, (select out from f where k = 't')), 'an expired permit blocks a new match');
update public.teachers set permit_expires_on = (now() at time zone 'Asia/Dubai')::date + 25 where id = (select out from f where k = 't');
update public.students set teacher_id = (select out from f where k = 't') where name = 'Doc Kid';
reset role; set local role service_role;
select pg_temp.ok((select count(*) = 1 and min(days_left) = 25 from public.permit_alerts_due() where teacher = 'Doc Teacher'), 'the 30 day alert is due');
select pg_temp.ok((select count(*) = 0 from public.permit_alerts_due() where teacher = 'Doc Teacher'), 'and is given once');
reset role;
update public.teachers set permit_expires_on = (now() at time zone 'Asia/Dubai')::date + 7 where id = (select out from f where k = 't');
select pg_temp.ok((select count(*) = 1 from public.permit_alerts_due() where teacher = 'Doc Teacher'), 'the 7 day alert follows');
update public.teachers set permit_expires_on = (now() at time zone 'Asia/Dubai')::date - 1 where id = (select out from f where k = 't');
set local role authenticated;
update public.students set grade = '6' where name = 'Doc Kid';
select pg_temp.ok((select grade = '6' from public.students where name = 'Doc Kid'), 'an existing match can still be edited after the permit expires');
reset role;
rollback;
\echo 'forms and documents: all passed'
