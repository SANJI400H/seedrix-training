-- 012: who referred a lead or a client.
-- Apply AFTER 011. Additive and safe to run again.

alter table public.leads add column if not exists referred_by text;
alter table public.clients add column if not exists referred_by text;

-- A client made from a lead keeps the name of the person who referred them.
create or replace function public.client_referral()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if nullif(trim(new.referred_by), '') is null and new.lead_id is not null then
    select l.referred_by into new.referred_by from public.leads l where l.id = new.lead_id;
  end if;
  return new;
end;
$$;
drop trigger if exists clients_referral on public.clients;
create trigger clients_referral before insert on public.clients
  for each row execute function public.client_referral();

notify pgrst, 'reload schema';
