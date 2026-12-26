-- 009: pay rules. Separate commission for new clients and renewals, VAT and payment
-- fees taken off before commission, teacher rates by class type and step, commission
-- payable only after the bank match, commission reversed on refunds, and a price list.
-- Apply AFTER 008. Additive and safe to run again. Payments saved before this keep
-- the split they were saved with.

-- ---------------------------------------------------------------------------
-- Commission rules, with a start date. Rows are never edited: a change is a new row,
-- so each payment can always show the rule it was saved with.
-- ---------------------------------------------------------------------------
create table if not exists public.pay_rules (
  id uuid primary key default gen_random_uuid(),
  starts_on date not null,
  new_pct numeric(5, 2) not null check (new_pct between 0 and 100),
  renewal_pct numeric(5, 2) not null check (renewal_pct between 0 and 100),
  -- estimate used until the real fee of a card payment is entered
  card_fee_pct numeric(5, 2) not null default 0 check (card_fee_pct between 0 and 100),
  card_fee_fixed numeric(12, 2) not null default 0 check (card_fee_fixed >= 0),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.pay_rules (starts_on, new_pct, renewal_pct)
select (now() at time zone 'Asia/Dubai')::date, 30, 10 where not exists (select 1 from public.pay_rules);

create or replace function public.pay_rule_on(p_date date)
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.pay_rules where starts_on <= p_date order by starts_on desc, created_at desc, id limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Teacher pay for one class, by class type and step (paying students the teacher
-- had on the first day of the month: 0-2, 3-5, 6 or more).
-- ---------------------------------------------------------------------------
create or replace function public.is_class_type(p text)
returns boolean language sql immutable as $$
  select p in ('online', 'ielts_toefl', 'home_1_6', 'home_7_12', 'online_premium');
$$;

create table if not exists public.teacher_rates (
  id uuid primary key default gen_random_uuid(),
  starts_on date not null,
  class_type text not null check (public.is_class_type(class_type)),
  step integer not null check (step in (1, 2, 3)),
  rate_aed numeric(12, 2) not null check (rate_aed >= 0),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists teacher_rates_lookup_idx on public.teacher_rates (class_type, step, starts_on desc);
insert into public.teacher_rates (starts_on, class_type, step, rate_aed)
select (now() at time zone 'Asia/Dubai')::date, v.t, v.s, v.r
from (values ('online', 1, 40), ('online', 2, 45), ('online', 3, 50),
  ('ielts_toefl', 1, 50), ('ielts_toefl', 2, 55), ('ielts_toefl', 3, 65),
  ('home_1_6', 1, 75), ('home_1_6', 2, 80), ('home_1_6', 3, 88),
  ('home_7_12', 1, 90), ('home_7_12', 2, 95), ('home_7_12', 3, 105),
  ('online_premium', 1, 75), ('online_premium', 2, 75), ('online_premium', 3, 75)) v(t, s, r)
where not exists (select 1 from public.teacher_rates);

-- ---------------------------------------------------------------------------
-- Price list. The website's published prices are loaded as confirmed. The new prices
-- are proposals: nothing uses them until the owner confirms each one.
-- ---------------------------------------------------------------------------
create table if not exists public.price_list (
  code text primary key,
  name text not null,
  class_type text not null check (public.is_class_type(class_type)),
  classes integer check (classes is null or classes > 0),
  price_aed numeric(12, 2) not null check (price_aed > 0),
  confirmed boolean not null default false,
  on_sale boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
-- the audit log and row history look rows up by id
alter table public.price_list add column if not exists id uuid not null default gen_random_uuid();
insert into public.price_list (code, name, class_type, classes, price_aed, confirmed, on_sale, sort) values
  ('online-english-1m', 'Online English, 1 month', 'online', 12, 1200, true, true, 1),
  ('online-language-1m', 'Online language, 1 month', 'online', 12, 1200, true, true, 2),
  ('online-ielts-toefl', 'IELTS or TOEFL online', 'ielts_toefl', 12, 1500, true, true, 3),
  ('home-foundation', 'Home, Grades 1 to 6', 'home_1_6', 12, 1800, true, true, 4),
  ('home-follow-up', 'Home, Grades 7 to 12', 'home_7_12', 12, 2200, true, true, 5),
  ('online-language-3m', 'Online language, 3 months (no longer sold)', 'online', null, 3000, true, false, 6),
  ('v2-online', 'Online (new price)', 'online', 12, 1400, false, true, 11),
  ('v2-ielts-toefl', 'IELTS or TOEFL (new price)', 'ielts_toefl', 12, 1800, false, true, 12),
  ('v2-home-1-6', 'Home, Grades 1 to 6 (new price)', 'home_1_6', 12, 2400, false, true, 13),
  ('v2-home-7-12', 'Home, Grades 7 to 12 (new price)', 'home_7_12', 12, 2900, false, true, 14),
  ('v2-online-premium', 'Online premium', 'online_premium', 12, 2050, false, true, 15)
on conflict (code) do nothing;

-- ---------------------------------------------------------------------------
-- New columns
-- ---------------------------------------------------------------------------
alter table public.enrolments
  add column if not exists class_type text,
  add column if not exists package_code text references public.price_list (code),
  add column if not exists ended_on date;
do $$ begin
  alter table public.enrolments add constraint enrolments_class_type_check check (class_type is null or public.is_class_type(class_type));
exception when duplicate_object then null; end $$;

alter table public.client_payments
  add column if not exists sale_type text,
  add column if not exists pay_rule_id uuid references public.pay_rules (id),
  add column if not exists vat_rate numeric(5, 2) not null default 0,
  add column if not exists vat_amount numeric(12, 2) not null default 0,
  -- the real fee once known; until then fee_amount is the owner's estimate
  add column if not exists fee_actual numeric(12, 2),
  add column if not exists fee_amount numeric(12, 2) not null default 0,
  -- commission is stored after this has been taken off
  add column if not exists commission_reversed numeric(12, 2) not null default 0;
do $$ begin
  alter table public.client_payments add constraint client_payments_sale_type_check check (sale_type is null or sale_type in ('new', 'renewal'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.client_payments add constraint client_payments_fee_check check (fee_actual is null or fee_actual between 0 and amount);
exception when duplicate_object then null; end $$;

-- true for refunds recorded from now on; older refunds never change a commission
alter table public.payouts add column if not exists reverses_commission boolean not null default false;

-- When a course ended, so past months can still be counted correctly.
create or replace function public.enrolment_ended()
returns trigger language plpgsql as $$
begin
  -- a course added as already finished keeps an empty date and is not counted
  if new.status in ('finished', 'cancelled') and old.status not in ('finished', 'cancelled') then
    new.ended_on := (now() at time zone 'Asia/Dubai')::date;
  elsif new.status not in ('finished', 'cancelled') then
    new.ended_on := null;
  end if;
  return new;
end;
$$;
drop trigger if exists enrolments_ended on public.enrolments;
create trigger enrolments_ended before update of status on public.enrolments
  for each row execute function public.enrolment_ended();

-- ---------------------------------------------------------------------------
-- A teacher's paying students on the first day of the month of p_date: students with
-- a course with this teacher that had begun, had not ended, and had been paid for.
-- ---------------------------------------------------------------------------
create or replace function public.teacher_paying_students(p_teacher uuid, p_date date)
returns integer language sql stable security definer set search_path = public as $$
  select count(distinct e.student_id)::int
  from public.enrolments e, (select date_trunc('month', p_date)::date as d) m
  where e.teacher_id = p_teacher
    and coalesce(e.start_date, m.d) <= m.d
    and (e.status = 'active' or (e.status in ('finished', 'cancelled') and e.ended_on > m.d))
    and exists (select 1 from public.client_payments p where p.enrolment_id = e.id and not p.void and p.paid_on <= m.d);
$$;
create or replace function public.teacher_step(p_teacher uuid, p_date date)
returns integer language sql stable security definer set search_path = public as $$
  select case when n >= 6 then 3 when n >= 3 then 2 else 1 end from (select public.teacher_paying_students(p_teacher, p_date) n) x;
$$;
create or replace function public.teacher_class_rate(p_teacher uuid, p_class_type text, p_date date)
returns numeric language sql stable security definer set search_path = public as $$
  select r.rate_aed from public.teacher_rates r
  where r.class_type = p_class_type and r.step = public.teacher_step(p_teacher, p_date) and r.starts_on <= p_date
  order by r.starts_on desc, r.created_at desc, r.id limit 1;
$$;
-- For the owner's and admins' screens. Teacher pay is never shown to sales.
create or replace function public.teacher_steps(p_date date)
returns table (teacher_id uuid, students integer, step integer) language sql stable security definer set search_path = public as $$
  select t.id, public.teacher_paying_students(t.id, p_date), public.teacher_step(t.id, p_date)
  from public.teachers t where public.is_manager() and t.status <> 'inactive';
$$;
revoke all on function public.pay_rule_on(date) from public, anon, authenticated;
revoke all on function public.teacher_paying_students(uuid, date) from public, anon, authenticated;
revoke all on function public.teacher_step(uuid, date) from public, anon, authenticated;
revoke all on function public.teacher_class_rate(uuid, text, date) from public, anon, authenticated;
revoke all on function public.teacher_steps(date) from public, anon;
grant execute on function public.teacher_steps(date) to authenticated;

-- ---------------------------------------------------------------------------
-- New client or renewal, from the client's history. Same rules as lib/ledger/sale-type.ts.
-- ---------------------------------------------------------------------------
create or replace function public.suggest_sale_type(p_student uuid, p_enrolment uuid, p_paid_on date, p_exclude uuid default null)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  fam uuid[]; st public.students; first_same record; n int; t text; paid numeric;
begin
  select * into st from public.students where id = p_student;
  select array_agg(s.id) into fam from public.students s where s.id = p_student or (st.client_id is not null and s.client_id = st.client_id);
  select count(*), sum(p.amount) into n, paid from public.client_payments p
    where p.student_id = any (fam) and not p.void and p.paid_on <= p_paid_on and p.id is distinct from p_exclude;
  if n = 0 then return 'new'; end if;
  if p_enrolment is not null then
    select p.paid_on, p.sale_type into first_same from public.client_payments p
      where p.enrolment_id = p_enrolment and not p.void and p.paid_on <= p_paid_on and p.id is distinct from p_exclude
      order by p.paid_on, p.created_at, p.id limit 1;
    if not found then return 'renewal'; end if;
    -- another instalment of the same course
    return coalesce(first_same.sale_type, case when exists (
      select 1 from public.client_payments p where p.student_id = any (fam) and not p.void and p.paid_on < first_same.paid_on
        and p.enrolment_id is distinct from p_enrolment) then 'renewal' else 'new' end);
  end if;
  -- no course on record: still paying off the first agreed fee
  if not exists (select 1 from public.enrolments e where e.student_id = p_student)
     and not exists (select 1 from public.client_payments p where p.student_id = any (fam) and p.student_id <> p_student and not p.void and p.paid_on <= p_paid_on)
     and st.agreed_fee > 0 and paid < st.agreed_fee then
    select p.sale_type into t from public.client_payments p
      where p.student_id = p_student and not p.void and p.paid_on <= p_paid_on and p.id is distinct from p_exclude
      order by p.paid_on desc, p.created_at desc, p.id limit 1;
    return coalesce(t, 'new');
  end if;
  return 'renewal';
end;
$$;
revoke all on function public.suggest_sale_type(uuid, uuid, date, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The money split. Keep in sync with lib/ledger/split.ts.
--   VAT        = the VAT inside the amount (only when VAT was on)
--   profit     = amount - VAT - teacher share - payment fee
--   commission = profit x rate, never below 0, less the part reversed by refunds
--   academy    = amount - VAT - teacher share - payment fee - commission
-- With no rule (a payment dated before the rules started) VAT and fee are 0 and the
-- rate is the old one from Settings, exactly as before.
-- ---------------------------------------------------------------------------
create or replace function public.client_payment_split()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  importing boolean := coalesce(current_setting('seedrix.importing', true), '') = 'on';
  person boolean := auth.uid() is not null;
  ru public.pay_rules; cfg public.settings; inv public.invoices; refunded numeric := 0; gross numeric;
begin
  if tg_op = 'INSERT' then
    select * into cfg from public.settings where id;
    new.pay_rule_id := public.pay_rule_on(new.paid_on);
    new.commission_reversed := 0;
    if not importing then new.commission_fixed := null; end if;
    if person and not public.is_manager() then
      new.sale_type := null; new.fee_actual := null;
    end if;
    -- sales always earn the commission on payments they record for their students
    if person and public.staff_role() = 'sales' then new.rep_id := public.staff_id(); end if;
    if new.pay_rule_id is null then
      new.sales_pct := coalesce(cfg.sales_pct, 80);
      new.vat_rate := 0;
    else
      new.sale_type := coalesce(new.sale_type, public.suggest_sale_type(new.student_id, new.enrolment_id, new.paid_on, new.id));
      -- the invoice decides the VAT when there is one; a new receipt follows Settings
      select * into inv from public.invoices where id = new.invoice_id;
      new.vat_rate := case
        when inv.id is null then case when cfg.vat_enabled and coalesce(cfg.trn, '') <> '' then cfg.vat_rate else 0 end
        when inv.vat_rate > 0 then inv.vat_rate
        when inv.vat_aed > 0 and inv.amount_aed > 0 then round(100 * inv.vat_aed / inv.amount_aed, 2)
        else 0 end;
    end if;
  else
    new.invoice_id := coalesce(new.invoice_id, old.invoice_id);
    new.pay_rule_id := old.pay_rule_id;
    new.sales_pct := old.sales_pct;
    new.vat_rate := old.vat_rate;
    if person and public.staff_role() = 'sales' then new.rep_id := old.rep_id; end if;
    if person and not public.is_manager() then
      if new.sale_type is distinct from old.sale_type then raise exception 'Only the owner or an admin can change new client or renewal.'; end if;
      if new.fee_actual is distinct from old.fee_actual then raise exception 'Only the owner or an admin can enter the payment fee.'; end if;
    end if;
    if new.pay_rule_id is null then
      new.fee_actual := old.fee_actual; -- saved before the rules: its split never changes for these
    elsif new.sale_type is null then
      new.sale_type := old.sale_type;
    end if;
    -- a corrected amount or teacher share is recalculated with the payment's own %
    new.commission_fixed := case
      when new.amount = old.amount and new.teacher_share = old.teacher_share then old.commission_fixed
      else null end;
    if old.teacher_share_pending and person and not public.is_manager()
       and (not new.teacher_share_pending or new.teacher_share is distinct from old.teacher_share) then
      raise exception 'Only the owner or an admin can enter the teacher share for this payment.';
    end if;
    if new.teacher_share_pending and not old.teacher_share_pending then
      raise exception 'The teacher share for this payment was already entered.';
    end if;
  end if;

  if new.pay_rule_id is null then
    new.vat_amount := 0; new.fee_amount := 0;
  else
    select * into ru from public.pay_rules where id = new.pay_rule_id;
    new.sales_pct := case when new.sale_type = 'new' then ru.new_pct else ru.renewal_pct end;
    new.vat_amount := new.amount - round(new.amount / (1 + new.vat_rate / 100), 2);
    if new.method = 'card' then
      new.fee_amount := least(new.amount, coalesce(new.fee_actual, round(new.amount * ru.card_fee_pct / 100 + ru.card_fee_fixed, 2)));
    else
      new.fee_actual := null; new.fee_amount := 0;
    end if;
  end if;

  if new.teacher_share_pending then
    new.teacher_share := 0;
    new.commission_fixed := null;
    new.commission := 0;
    new.commission_reversed := 0;
    new.academy := 0;
    return new;
  end if;
  if new.teacher_share > new.amount then
    raise exception 'Teacher share (%) cannot exceed the payment amount (%)', new.teacher_share, new.amount;
  end if;
  gross := coalesce(new.commission_fixed,
    greatest(0, round((new.amount - new.vat_amount - new.teacher_share - new.fee_amount) * new.sales_pct / 100, 2)));
  if tg_op = 'UPDATE' then
    select coalesce(sum(o.amount), 0) into refunded from public.payouts o
      where o.client_payment_id = new.id and o.type = 'refund' and o.reverses_commission and not o.void;
  end if;
  new.commission_reversed := round(gross * least(refunded, new.amount) / new.amount, 2);
  new.commission := gross - new.commission_reversed;
  new.academy := new.amount - new.vat_amount - new.fee_amount - new.teacher_share - new.commission;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Payouts: commission only after the client's money is matched to the bank, and
-- refunds take the commission back. Same as 005 plus these rules.
-- ---------------------------------------------------------------------------
create or replace function public.payout_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  importing boolean := coalesce(current_setting('seedrix.importing', true), '') = 'on';
  changed boolean;
  p public.client_payments;
begin
  if tg_op = 'INSERT' or new.method is distinct from old.method then
    if new.method <> 'bank_transfer' then
      raise exception 'Payouts can only be made by bank transfer from the company account.';
    end if;
  end if;
  changed := tg_op = 'INSERT'
    or new.type is distinct from old.type
    or new.client_payment_id is distinct from old.client_payment_id
    or new.amount is distinct from old.amount
    or new.void is distinct from old.void;
  if tg_op = 'UPDATE' then new.reverses_commission := old.reverses_commission; else new.reverses_commission := false; end if;
  if new.void or not changed then return new; end if;
  select * into p from public.client_payments where id = new.client_payment_id;

  if new.type = 'commission' then
    -- commission is not payable while the teacher share is missing
    if p.teacher_share_pending then
      raise exception 'Commission cannot be paid yet: the teacher share for this payment has not been entered.';
    end if;
    if not importing then
      if p.id is null then raise exception 'Choose the client payment this commission comes from.'; end if;
      if p.void or not exists (select 1 from public.bank_matches m
          where m.client_payment_id = p.id and m.unmatched_at is null and m.matched_amount = p.amount) then
        raise exception 'Commission cannot be paid yet: the client''s payment is not matched to the bank.';
      end if;
    end if;
  elsif new.type = 'refund' and not importing then
    if p.id is null then raise exception 'Choose the client payment you are refunding.'; end if;
    if tg_op = 'INSERT' or old.type <> 'refund' or p.pay_rule_id is not null then new.reverses_commission := true; end if;
  end if;
  return new;
end;
$$;

create or replace function public.payout_refund_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- touching the payment makes client_payment_split() work the commission out again
  if new.reverses_commission or (tg_op = 'UPDATE' and old.reverses_commission) then
    update public.client_payments set updated_at = now()
    where not void and id in (new.client_payment_id, case when tg_op = 'UPDATE' then old.client_payment_id end);
  end if;
  return null;
end;
$$;
drop trigger if exists payouts_refund_sync on public.payouts;
create trigger payouts_refund_sync after insert or update on public.payouts
  for each row execute function public.payout_refund_sync();

-- ---------------------------------------------------------------------------
-- Row metadata, activity log and permissions
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['pay_rules', 'teacher_rates', 'price_list'] loop
    execute format('drop trigger if exists %I_meta on public.%I', t, t);
    execute format('create trigger %I_meta before insert or update on public.%I for each row execute function public.set_row_meta()', t, t);
    execute format('drop trigger if exists %I_audit on public.%I', t, t);
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert on public.%I to authenticated', t);
    execute format('grant select on public.%I to service_role', t);
    execute format('drop policy if exists %I_insert on public.%I', t, t);
    execute format('create policy %I_insert on public.%I for insert to authenticated with check (public.is_owner())', t, t);
    execute format('drop policy if exists %I_select on public.%I', t, t);
  end loop;
end $$;
create policy pay_rules_select on public.pay_rules for select to authenticated using (public.is_staff());
create policy price_list_select on public.price_list for select to authenticated using (public.is_staff());
create policy teacher_rates_select on public.teacher_rates for select to authenticated using (public.is_manager());
grant update (name, class_type, classes, price_aed, confirmed, on_sale, sort) on public.price_list to authenticated;
drop policy if exists price_list_update on public.price_list;
create policy price_list_update on public.price_list for update to authenticated using (public.is_owner()) with check (public.is_owner());

notify pgrst, 'reload schema';
