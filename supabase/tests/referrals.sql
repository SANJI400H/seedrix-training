-- Referral test for migration 012. Made-up data, rolled back at the end.
\set ON_ERROR_STOP 1
begin;
insert into public.leads (id, name, source, referred_by) values ('33333333-3333-4333-8333-333333333333', 'Ref Lead', 'referral', 'Umm Test');
insert into public.clients (name, lead_id) values ('Ref One', '33333333-3333-4333-8333-333333333333');
insert into public.clients (name, lead_id, referred_by) values ('Ref Two', '33333333-3333-4333-8333-333333333333', 'Someone else');
insert into public.clients (name) values ('Ref Three');
do $$ begin
  if (select string_agg(coalesce(referred_by, '-'), ',' order by name) from public.clients where name like 'Ref %') <> 'Umm Test,-,Someone else' then
    raise exception 'REFERRAL TEST FAILED';
  end if;
end $$;
rollback;
\echo 'referrals: all passed'
