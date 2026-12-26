-- Website payment tests for migration 008. Made-up data, rolled back at the end.
\set ON_ERROR_STOP 1
begin;
create temp table u (k text primary key, id uuid default gen_random_uuid()); grant select on u to authenticated, service_role;
insert into u (k) values ('admin'), ('sales');
insert into auth.users (id, email, aud, role) select id, 'web-' || k || '@test.local', 'authenticated', 'authenticated' from u;
insert into public.staff (user_id, email, full_name, role) select id, 'web-' || k || '@test.local', 'WEB ' || k, k from u;
create temp table r (k text primary key, id uuid); grant all on r to authenticated, service_role;
create or replace function pg_temp.act(p text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select id from u where k = p), 'role', 'authenticated')::text, true); end $$;
create or replace function pg_temp.ok(b boolean, m text) returns void language plpgsql as $$ begin
  if not coalesce(b, false) then raise exception 'WEBSITE TEST FAILED: %', m; end if; raise notice 'ok: %', m; end $$;
create or replace function pg_temp.fails(q text, m text) returns void language plpgsql as $$ begin
  begin execute q; exception when others then raise notice 'ok: % (%)', m, sqlerrm; return; end;
  raise exception 'WEBSITE TEST FAILED: %', m; end $$;
create or replace function pg_temp.inv(p_k text, p_phone text, p_total numeric, p_status text default 'issued') returns void language plpgsql as $$ begin
  with n as (insert into public.invoices (invoice_number, locale, path, status, service, description, amount_aed, total_aed, client_name, client_mobile, client_email, hours, recruit_email)
    values ('WEB-' || p_k, 'en', 'self_serve', p_status, 'online-tutoring', 'Online English', p_total, p_total, 'Web Parent ' || p_k, p_phone, 'w@test.local', 12, case when p_k = 'a' then 'WEB-sales@test.local' end) returning id)
  insert into r select p_k, id from n; end $$;

select pg_temp.inv('a', '0509990001', 1200), pg_temp.inv('b', '+971509990001', 1500), pg_temp.inv('c', '0509990003', 900, 'paid'), pg_temp.inv('d', '0509990004', 900, 'cancelled'), pg_temp.inv('e', '0509990005', 1000);
insert into public.leads (name, phone, source) values ('Web Lead', '+971509990001', 'tiktok');
insert into public.clients (name, phone) values ('Fee Parent', '+971509990005');
insert into public.students (client_id, name, agreed_fee) select id, 'Fee Kid', 700 from public.clients where name = 'Fee Parent';

select pg_temp.act('sales'); set local role authenticated;
select pg_temp.fails(format('select public.settle_website_invoice(%L, 1200, ''card'')', (select id from r where k = 'a')), 'sales cannot record a website payment');
reset role; set local role service_role; select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select pg_temp.fails(format('select public.settle_website_invoice(%L, 1199.99, ''card'')', (select id from r where k = 'a')), 'less than the total is refused');
select pg_temp.fails(format('select public.settle_website_invoice(%L, 900, ''card'')', (select id from r where k = 'd')), 'a cancelled invoice is refused');
select pg_temp.fails(format('select public.settle_website_invoice(%L, 1200, ''cash'')', (select id from r where k = 'a')), 'cash is refused');
select pg_temp.ok((select kind is null and status = 'issued' from public.invoices where invoice_number = 'WEB-a'), 'a refused payment changes nothing');
insert into r select 'pa', public.settle_website_invoice(id, 1200, 'card', 'online:web-1') from r where k = 'a';
select pg_temp.ok((select p.amount = 1200 and p.teacher_share_pending and p.commission = 0 and e.classes = 12 and e.agreed_fee = 1200 and s.agreed_fee = 1200 and s.name like '%(student name needed)' and c.source = 'tiktok' and sf.full_name = 'WEB sales' and i.status = 'paid' and i.kind = 'bill' and i.amount_paid = 1200
  from public.client_payments p join public.enrolments e on e.id = p.enrolment_id join public.students s on s.id = p.student_id join public.clients c on c.id = s.client_id join public.staff sf on sf.id = p.rep_id join public.invoices i on i.id = p.invoice_id where p.id = (select id from r where k = 'pa')), 'the payment, client, student and course are recorded and the invoice is paid');
select pg_temp.ok((select stage = 'enrolled' from public.leads where name = 'Web Lead'), 'the lead is marked enrolled');
select pg_temp.ok((select public.settle_website_invoice(id, 1200, 'card', 'online:web-1') is null and public.settle_website_invoice(id, 1200, 'card', 'online:web-2') is null from r where k = 'a'), 'the same purchase is recorded once');
insert into r select 'pb', public.settle_website_invoice(id, 1600, 'card', 'online:web-3') from r where k = 'b';
select pg_temp.ok((select count(*) = 1 from public.clients where right(phone, 9) = '509990001') and (select a.student_id = b.student_id and b.overpay_confirmed and b.amount = 1600 from public.client_payments a, public.client_payments b where a.id = (select id from r where k = 'pa') and b.id = (select id from r where k = 'pb')), 'the same phone number is the same client, and too much is flagged');
insert into r select 'pe', public.settle_website_invoice(id, 1000, 'card', 'online:web-4') from r where k = 'e';
select pg_temp.ok((select agreed_fee = 700 from public.students where name = 'Fee Kid') and (select count(*) = 2 from public.students s join public.clients c on c.id = s.client_id where c.name = 'Fee Parent'), 'a fee typed on an older student is not replaced');
reset role; select pg_temp.act('admin'); set local role authenticated;
select pg_temp.fails(format('select public.settle_website_invoice(%L, 900, ''bank_transfer'', null, current_date + 5)', (select id from r where k = 'c')), 'a future date is refused');
insert into r select 'pc', public.settle_website_invoice(id, 900, 'bank_transfer', 'WIO-9', '2026-11-02') from r where k = 'c';
select pg_temp.ok((select p.paid_on = '2026-11-02' and p.method = 'bank_transfer' and i.status = 'paid' from public.client_payments p join public.invoices i on i.id = p.invoice_id where p.id = (select id from r where k = 'pc')), 'an admin can add an older paid website invoice to the ledger');
rollback;
