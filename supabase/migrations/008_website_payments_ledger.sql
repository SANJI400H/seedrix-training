-- 008: money paid on a website or quoted invoice reaches the ledger.
-- Apply AFTER 007. Additive and safe to run again. No existing row is changed.

-- Records a website invoice (kind is null) as paid: finds or creates the client, the
-- student and the course, writes ONE client payment, and turns the invoice into a
-- normal linked invoice, so its status follows the ledger from now on.
-- All of it happens, or none of it. Returns null when this money is already recorded.
--   * the payment webhook calls it with the service role
--   * the owner or an admin calls it for a bank transfer, or for an old paid invoice
create or replace function public.settle_website_invoice(
  p_invoice uuid, p_amount numeric, p_method text, p_ref text default null,
  p_paid_on date default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  inv public.invoices; ld public.leads;
  key text; n int; cid uuid; sid uuid; rep uuid; pid uuid; course_name text;
begin
  if auth.role() is distinct from 'service_role' and not public.is_manager() then
    raise exception 'Only the owner or an admin can do this';
  end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Amount must be more than zero'; end if;
  if p_paid_on > (now() at time zone 'Asia/Dubai')::date then raise exception 'The date can''t be in the future'; end if;
  select * into inv from public.invoices where id = p_invoice for update;
  if not found then raise exception 'Invoice not found'; end if;
  if p_ref is not null and exists (select 1 from public.client_payments where bank_ref = p_ref and not void) then return null; end if;
  if inv.kind is not null then return null; end if; -- another delivery recorded it first
  if inv.status = 'cancelled' then raise exception 'This invoice is cancelled'; end if;
  if round(p_amount, 2) < inv.total_aed then
    raise exception 'AED % is less than the invoice total of AED %', p_amount, inv.total_aed;
  end if;
  course_name := coalesce(nullif(trim(inv.description), ''), inv.service);

  -- the client, only when exactly one has this number
  key := right(regexp_replace(coalesce(inv.client_mobile, ''), '\D', '', 'g'), 9);
  if length(key) = 9 then
    select count(*), min(c.id::text)::uuid into n, cid from public.clients c
    where key in (right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 9),
                  right(regexp_replace(coalesce(c.phone2, ''), '\D', '', 'g'), 9),
                  right(regexp_replace(coalesce(c.whatsapp, ''), '\D', '', 'g'), 9));
    if n <> 1 then cid := null; end if;
    select * into ld from public.leads l
    where right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 9) = key order by l.created_at desc limit 1;
  end if;
  select coalesce((select c.rep_id from public.clients c where c.id = cid),
                  (select s.id from public.staff s where lower(s.email) = lower(inv.recruit_email) and s.active limit 1),
                  ld.assigned_rep_id) into rep;

  if cid is null then
    insert into public.clients (name, phone, email, payer_names, source, lead_id, rep_id, notes)
    values (inv.client_name, inv.client_mobile, inv.client_email, inv.client_name, coalesce(ld.source, 'website'), ld.id, rep,
            'Created from website invoice ' || inv.invoice_number)
    returning id into cid;
  else
    -- their only student, unless a fee was typed there without a course (a new course would replace it)
    select count(*), min(s.id::text)::uuid into n, sid from public.students s where s.client_id = cid and s.status <> 'archived';
    if n <> 1 or exists (select 1 from public.students s where s.id = sid and s.agreed_fee > 0
        and not exists (select 1 from public.enrolments e where e.student_id = s.id)) then
      sid := null;
    end if;
  end if;
  if sid is null then
    insert into public.students (client_id, name, phone, payer_name, rep_id, lead_id, course)
    values (cid, inv.client_name || ' (student name needed)', inv.client_mobile, inv.client_name, rep, ld.id, course_name)
    returning id into sid;
  end if;
  update public.leads set stage = 'enrolled' where id = ld.id and stage <> 'enrolled';

  -- the price was agreed when the invoice was issued, so it isn't a new discount (010)
  perform set_config('seedrix.settling', 'on', true);
  insert into public.enrolments (student_id, rep_id, course, classes, agreed_fee, status, notes)
  values (sid, rep, course_name, inv.hours, inv.total_aed, 'active', 'Bought with invoice ' || inv.invoice_number)
  returning id into pid;
  perform set_config('seedrix.settling', 'off', true);
  update public.invoices set kind = 'bill', student_id = sid, client_id = cid, payment_method = coalesce(payment_method, p_method)
  where id = inv.id;
  insert into public.client_payments (paid_on, student_id, enrolment_id, amount, method, payer_name, bank_ref, rep_id,
    teacher_share, teacher_share_pending, invoice_id, overpay_confirmed, note)
  values (coalesce(p_paid_on, (now() at time zone 'Asia/Dubai')::date), sid, pid, round(p_amount, 2), p_method, inv.client_name, p_ref, rep,
    0, true, inv.id, round(p_amount, 2) > inv.total_aed,
    coalesce(p_note, 'Paid for invoice ' || inv.invoice_number || '.') || ' Teacher share needed.')
  returning id into pid;
  return pid;
end;
$$;
revoke all on function public.settle_website_invoice(uuid, numeric, text, text, date, text) from public, anon;
grant execute on function public.settle_website_invoice(uuid, numeric, text, text, date, text) to authenticated, service_role;

notify pgrst, 'reload schema';
