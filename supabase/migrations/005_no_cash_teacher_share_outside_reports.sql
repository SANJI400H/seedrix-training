-- 005: no cash or personal accounts, commission held until the teacher share is
-- entered, and the owner's reports of money paid outside the company.
-- Apply AFTER 004. Additive and safe to run again. No existing row is changed.

-- ---------------------------------------------------------------------------
-- Allowed methods for NEW money. The old check constraints still allow 'cash'
-- and 'staff' so rows recorded before this migration stay readable and editable;
-- these triggers stop anyone (staff, website or service role) adding more.
-- ---------------------------------------------------------------------------
create or replace function public.client_payment_method_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.method is distinct from old.method then
    if new.method not in ('bank_transfer', 'card') then
      raise exception 'Client payments can only be a bank transfer or a card payment. Cash and personal accounts are not allowed.';
    end if;
  end if;
  if new.received_by_staff_id is not null
     and (tg_op = 'INSERT' or new.received_by_staff_id is distinct from old.received_by_staff_id)
     and new.method in ('bank_transfer', 'card') then
    raise exception 'A client payment cannot be received by a staff member.';
  end if;
  return new;
end;
$$;
drop trigger if exists client_payments_guard on public.client_payments;
create trigger client_payments_guard before insert or update on public.client_payments
  for each row execute function public.client_payment_method_guard();

create or replace function public.payout_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or new.method is distinct from old.method then
    if new.method <> 'bank_transfer' then
      raise exception 'Payouts can only be made by bank transfer from the company account.';
    end if;
  end if;
  -- commission is not payable while the teacher share is missing
  if new.type = 'commission' and new.client_payment_id is not null and not new.void
     and (tg_op = 'INSERT'
          or new.type is distinct from old.type
          or new.client_payment_id is distinct from old.client_payment_id
          or new.amount is distinct from old.amount
          or new.void is distinct from old.void)
     and exists (select 1 from public.client_payments p where p.id = new.client_payment_id and p.teacher_share_pending) then
    raise exception 'Commission cannot be paid yet: the teacher share for this payment has not been entered.';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Teacher share needed: commission and academy share stay at 0 until an owner
-- or admin enters the share. Existing rows keep false and are not recalculated.
-- ---------------------------------------------------------------------------
alter table public.client_payments add column if not exists teacher_share_pending boolean not null default false;
-- true only for payments created by settle_outside_report() below
alter table public.client_payments add column if not exists outside_settled boolean not null default false;
create index if not exists client_payments_share_pending_idx on public.client_payments (id) where teacher_share_pending;

drop trigger if exists payouts_guard on public.payouts;
create trigger payouts_guard before insert or update on public.payouts
  for each row execute function public.payout_guard();

-- Same as 003 plus the pending rule. Keep in sync with lib/ledger/split.ts.
create or replace function public.client_payment_split()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    select s.sales_pct into new.sales_pct from public.settings s where s.id;
    new.sales_pct := coalesce(new.sales_pct, 80);
    -- sales always earn the commission on payments they record for their students
    if auth.uid() is not null and public.staff_role() = 'sales' then
      new.rep_id := public.staff_id();
    end if;
  else
    new.sales_pct := old.sales_pct;
    new.invoice_id := coalesce(new.invoice_id, old.invoice_id);
    if auth.uid() is not null and public.staff_role() = 'sales' then
      new.rep_id := old.rep_id;
    end if;
    if old.teacher_share_pending and auth.uid() is not null and not public.is_manager()
       and (not new.teacher_share_pending or new.teacher_share is distinct from old.teacher_share) then
      raise exception 'Only the owner or an admin can enter the teacher share for this payment.';
    end if;
    if new.teacher_share_pending and not old.teacher_share_pending then
      raise exception 'The teacher share for this payment was already entered.';
    end if;
  end if;
  if new.teacher_share_pending then
    new.teacher_share := 0;
    new.commission := 0;
    new.academy := 0;
    return new;
  end if;
  if new.teacher_share > new.amount then
    raise exception 'Teacher share (%) cannot exceed the payment amount (%)', new.teacher_share, new.amount;
  end if;
  new.commission := round((new.amount - new.teacher_share) * new.sales_pct / 100, 2);
  new.academy := new.amount - new.teacher_share - new.commission;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Money paid outside the company: the owner's private list. It is NOT a client
-- payment, so no balance, total, invoice or commission can count it. It becomes
-- one only through settle_outside_report(), together with its bank match.
-- ---------------------------------------------------------------------------
create table if not exists public.outside_payment_reports (
  id uuid primary key default gen_random_uuid(),
  paid_on date not null,
  student_id uuid not null references public.students (id),
  amount numeric(12, 2) not null check (amount > 0),
  how text not null check (how in ('cash', 'personal_account')),
  received_by_staff_id uuid references public.staff (id),
  received_by text,
  payer_name text,
  note text not null check (length(trim(note)) > 0),
  client_payment_id uuid references public.client_payments (id),
  closed boolean not null default false,
  closed_reason text,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint outside_reports_closed_reason check (not closed or length(trim(coalesce(closed_reason, ''))) > 0)
);
create index if not exists outside_reports_student_idx on public.outside_payment_reports (student_id);
create unique index if not exists outside_reports_payment_key on public.outside_payment_reports (client_payment_id) where client_payment_id is not null;

drop trigger if exists outside_payment_reports_meta on public.outside_payment_reports;
create trigger outside_payment_reports_meta before insert or update on public.outside_payment_reports
  for each row execute function public.set_row_meta();
drop trigger if exists outside_payment_reports_audit on public.outside_payment_reports;
create trigger outside_payment_reports_audit after insert or update or delete on public.outside_payment_reports
  for each row execute function public.audit_row();

alter table public.outside_payment_reports enable row level security;
revoke all on public.outside_payment_reports from public, anon, authenticated;
-- client_payment_id is never writable from the app: only the function below sets it
grant select on public.outside_payment_reports to authenticated;
grant insert (paid_on, student_id, amount, how, received_by_staff_id, received_by, payer_name, note)
  on public.outside_payment_reports to authenticated;
grant update (closed, closed_reason) on public.outside_payment_reports to authenticated;
grant select on public.outside_payment_reports to service_role;

drop policy if exists outside_reports_select on public.outside_payment_reports;
create policy outside_reports_select on public.outside_payment_reports for select to authenticated using (public.is_owner());
drop policy if exists outside_reports_insert on public.outside_payment_reports;
create policy outside_reports_insert on public.outside_payment_reports for insert to authenticated with check (public.is_owner());
drop policy if exists outside_reports_update on public.outside_payment_reports;
create policy outside_reports_update on public.outside_payment_reports for update to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- The activity log keeps these reports too, but only the owner can read those entries.
drop policy if exists audit_log_select on public.audit_log;
create policy audit_log_select on public.audit_log for select to authenticated using (
  public.is_owner()
  or (public.is_manager() and table_name <> 'outside_payment_reports')
  or (public.is_staff() and actor = auth.uid() and table_name <> 'outside_payment_reports')
);

-- The money reached the company account: record it as a bank transfer and match it
-- to that statement line, both or neither. The amounts must be the same.
create or replace function public.settle_outside_report(p_report uuid, p_bank_line uuid, p_invoice uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r public.outside_payment_reports;
  l public.bank_lines;
  inv public.invoices;
  pid uuid;
begin
  if not public.is_owner() then raise exception 'Only the owner can do this'; end if;
  select * into r from public.outside_payment_reports where id = p_report for update;
  if not found then raise exception 'Report not found'; end if;
  if r.closed then raise exception 'This report is closed'; end if;
  if r.client_payment_id is not null then raise exception 'This report is already matched to the bank'; end if;
  select * into l from public.bank_lines where id = p_bank_line for update;
  if not found or l.ignored then raise exception 'Bank line not found'; end if;
  if l.amount <> r.amount then
    raise exception 'The bank line is AED % but the report is AED %. They must be the same.', l.amount, r.amount;
  end if;
  if exists (select 1 from public.bank_matches m where m.bank_line_id = l.id and m.unmatched_at is null) then
    raise exception 'That bank line is already matched to another entry';
  end if;
  if p_invoice is not null then
    select * into inv from public.invoices where id = p_invoice;
    if not found or inv.kind is distinct from 'bill' or inv.student_id is distinct from r.student_id
       or inv.status not in ('issued', 'partial') then
      raise exception 'That invoice is not an open invoice for this student';
    end if;
  end if;

  insert into public.client_payments (paid_on, student_id, amount, method, payer_name, bank_ref, rep_id,
    teacher_share, teacher_share_pending, outside_settled, invoice_id, note)
  select l.booked_on, r.student_id, r.amount, 'bank_transfer', r.payer_name, l.ref, s.rep_id,
    0, true, true, p_invoice, 'Reached the company account after first being paid outside it. Enter the teacher share.'
  from public.students s where s.id = r.student_id
  returning id into pid;
  insert into public.bank_matches (bank_line_id, client_payment_id, matched_amount) values (l.id, pid, r.amount);
  update public.outside_payment_reports set client_payment_id = pid where id = r.id;
  if p_invoice is null then perform public.create_payment_invoice(pid); end if;
  return pid;
end;
$$;
revoke all on function public.settle_outside_report(uuid, uuid, uuid) from public, anon;
grant execute on function public.settle_outside_report(uuid, uuid, uuid) to authenticated;

-- If that bank match is removed, or the payment is voided, the money no longer
-- counts as received: the payment is void and the report opens again. The voided
-- payment can't be restored, because that would count money with no bank match;
-- matching the report again records a new payment.
create or replace function public.outside_report_unmatched()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.unmatched_at is not null and old.unmatched_at is null and new.client_payment_id is not null then
    update public.client_payments
      set void = true, void_reason = 'Bank match removed: this money is not confirmed in the company account'
      where id = new.client_payment_id and outside_settled and not void;
  end if;
  return null;
end;
$$;
drop trigger if exists bank_matches_outside_report on public.bank_matches;
create trigger bank_matches_outside_report after update on public.bank_matches
  for each row execute function public.outside_report_unmatched();

create or replace function public.outside_payment_void()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.outside_settled := old.outside_settled;
  if old.outside_settled and old.void and not new.void then
    raise exception 'This money was first paid outside the company. Match the owner''s report to the bank again instead of restoring this entry.';
  end if;
  if old.outside_settled and new.void and not old.void then
    update public.outside_payment_reports set client_payment_id = null where client_payment_id = new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists client_payments_outside on public.client_payments;
create trigger client_payments_outside before update on public.client_payments
  for each row execute function public.outside_payment_void();

notify pgrst, 'reload schema';
