-- Onboarding form tests for migration 007. Made-up data, rolled back at the end.
\set ON_ERROR_STOP 1
begin;
create temp table u (k text primary key, id uuid default gen_random_uuid()); grant select on u to authenticated, service_role;
insert into u (k) values ('owner'), ('admin'), ('sales'), ('sales2');
insert into auth.users (id, email, aud, role) select id, 'onb-' || k || '@test.local', 'authenticated', 'authenticated' from u;
insert into public.staff (user_id, full_name, role) select id, 'ONB ' || k, regexp_replace(k, '\d', '') from u;
create temp table f (k text primary key, id uuid, token text, out uuid); grant all on f to authenticated, service_role;
create or replace function pg_temp.act(p text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from u where k = p), 'role', 'authenticated')::text, true); end $$;
create or replace function pg_temp.ok(b boolean, m text) returns void language plpgsql as $$ begin
  if not coalesce(b, false) then raise exception 'ONBOARDING TEST FAILED: %', m; end if; raise notice 'ok: %', m; end $$;
create or replace function pg_temp.fails(q text, m text) returns void language plpgsql as $$ begin
  begin execute q; exception when others then raise notice 'ok: % (%)', m, sqlerrm; return; end;
  raise exception 'ONBOARDING TEST FAILED: %', m; end $$;

select pg_temp.act('sales'); set local role authenticated;
insert into f (k, id, token) values ('c', null, null);
with n as (insert into public.onboarding_forms (kind, recipient, rep_id) select 'client', 'Onb Parent', id from public.staff where full_name = 'ONB sales' returning id, token) update f set id = n.id, token = n.token from n where k = 'c';
select pg_temp.fails($$insert into public.onboarding_forms (kind, recipient) values ('teacher', 'x')$$, 'sales cannot invite teachers');
select pg_temp.fails($$insert into public.onboarding_forms (kind, recipient, status) values ('client', 'x', 'accepted')$$, 'status cannot be set directly');
select pg_temp.fails($$update public.onboarding_forms set data = '{}'$$, 'answers cannot be edited by staff');
select pg_temp.fails($$select public.onboarding_submit('x', '{}', 'v')$$, 'staff cannot call the public submit function');
select pg_temp.act('sales2');
select pg_temp.ok((select count(*) = 0 from public.onboarding_forms), 'a rep cannot see another rep''s forms');
select pg_temp.fails(format('select public.onboarding_link(%L, ''cancel'')', (select id from f where k = 'c')), 'a rep cannot cancel another rep''s link');
select pg_temp.act('admin');
insert into f (k) values ('t');
with n as (insert into public.onboarding_forms (kind, recipient) values ('teacher', 'Onb Teacher') returning id, token) update f set id = n.id, token = n.token from n where k = 't';
reset role;

set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.ok(public.onboarding_open('nope') is null, 'an unknown link opens nothing');
select pg_temp.ok((select public.onboarding_open(token) ->> 'state' = 'sent' from f where k = 'c'), 'the link opens the form');
select pg_temp.ok((select public.onboarding_submit(token, '{"name":"Onb Parent","phone":"+971500007001","payer_names":"Onb Parent","emergency_contact":"Aunt","notes":"call evenings","students":[{"name":"Kid One","grade":"4","subjects":"Maths","delivery_mode":"home","date_of_birth":"2017-02-03"},{"name":"Kid Two","grade":"6","subjects":"Arabic","delivery_mode":"online"}]}', 'v1') from f where k = 'c'), 'the form is submitted');
select pg_temp.ok((select not public.onboarding_submit(token, '{"name":"Changed"}', 'v1') from f where k = 'c'), 'a link works once');
select pg_temp.ok((select public.onboarding_open(token) -> 'data' = '{}' from f where k = 'c'), 'answers are not shown through the link');
select pg_temp.ok((select public.onboarding_submit(token, '{"name":"Onb Teacher","phone":"+971500007002","iban":"AE070331234567890123456","expected_rate":"80","qualifications":"BSc"}', 'v1') from f where k = 't'), 'the teacher form is submitted');
reset role;

select pg_temp.act('sales'); set local role authenticated;
select pg_temp.fails(format('select public.onboarding_accept(%L)', (select id from f where k = 'c')), 'sales cannot accept a form');
select pg_temp.act('admin');
select public.onboarding_return(id, false, 'Please add the school') from f where k = 't';
reset role; set local role service_role;
select pg_temp.ok((select o ->> 'review_note' = 'Please add the school' and o -> 'data' ->> 'name' = 'Onb Teacher' and not (o -> 'data') ? 'iban' from (select public.onboarding_open(token) o from f where k = 't') x), 'asking for changes reopens the form without the IBAN');
select public.onboarding_submit(token, '{"name":"Onb Teacher","phone":"+971500007002","expected_rate":"80","qualifications":"BSc Maths"}', 'v1') from f where k = 't';
reset role; set local role authenticated;
update f set out = public.onboarding_accept(id) where k in ('c', 't');
select pg_temp.ok((select c.onboarding_done and c.terms_accepted and c.payment_link_only and c.notes like '%call evenings%' and s.full_name = 'ONB sales' from public.clients c join f on f.out = c.id join public.staff s on s.id = c.rep_id where k = 'c'), 'accepting creates the client for the right rep');
select pg_temp.ok((select count(*) = 2 and bool_and(consent_signed) and max(date_of_birth) = '2017-02-03' from public.students s join f on f.out = s.client_id where k = 'c'), 'and both students');
select pg_temp.ok((select t.status = 'onboarding' and t.form_received and not t.id_checked and not t.owner_approved and t.iban = 'AE070331234567890123456' and t.rate_aed is null from public.teachers t join f on f.out = t.id where k = 't'), 'accepting a teacher does not approve them');
select pg_temp.ok((select not data ? 'iban' from public.onboarding_forms o join f using (id) where k = 't'), 'the IBAN is removed from the form after acceptance');
select pg_temp.fails(format('select public.onboarding_accept(%L)', (select id from f where k = 'c')), 'a form cannot be accepted twice');
select pg_temp.ok(not exists (select 1 from public.audit_log where table_name = 'onboarding_forms' and (before::text || after::text ~ 'AE07|"token"|Kid One')), 'links and answers stay out of the activity log');

-- existing profile, renewed and expired links, reject
insert into f (k) values ('d');
with n as (insert into public.onboarding_forms (kind, recipient) values ('client', 'Onb Parent') returning id, token) update f set id = n.id, token = n.token from n where k = 'd';
select public.onboarding_link(id, 'renew') from f where k = 'd';
reset role; set local role service_role;
select pg_temp.ok((select public.onboarding_open(token) is null from f where k = 'd'), 'a renewed link stops the old one');
update f set token = o.token from public.onboarding_forms o where o.id = f.id and k = 'd';
update public.onboarding_forms set expires_at = now() - interval '1 minute' where id = (select id from f where k = 'd');
select pg_temp.ok((select public.onboarding_open(token) ->> 'state' = 'expired' and not public.onboarding_submit(token, '{}', 'v1') from f where k = 'd'), 'an expired link cannot be used');
update public.onboarding_forms set expires_at = now() + interval '1 day' where id = (select id from f where k = 'd');
select public.onboarding_submit(token, '{"name":"Onb Parent","phone":"+971500007001","students":[{"name":"kid one","grade":"5"},{"name":"Kid Three","grade":"1"}]}', 'v1') from f where k = 'd';
reset role; set local role authenticated;
select public.onboarding_accept((select id from f where k = 'd'), (select out from f where k = 'c'));
select pg_temp.ok((select count(*) = 3 and max(grade) filter (where lower(name) = 'kid one') = '5' from public.students s join f on f.out = s.client_id where k = 'c'), 'using an existing client updates the child it knows and adds only the new one');
insert into f (k) values ('r');
with n as (insert into public.onboarding_forms (kind, recipient) values ('client', 'Onb Reject') returning id, token) update f set id = n.id, token = n.token from n where k = 'r';
reset role; set local role service_role; select public.onboarding_submit(token, '{"name":"Private"}', 'v1') from f where k = 'r';
reset role; set local role authenticated; select public.onboarding_return(id, true, 'Spam') from f where k = 'r';
select pg_temp.ok((select status = 'rejected' and data = '{}' from public.onboarding_forms o join f using (id) where k = 'r'), 'rejecting deletes the answers');
reset role;
rollback;
