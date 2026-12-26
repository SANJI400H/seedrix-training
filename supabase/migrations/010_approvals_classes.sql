-- 010: owner approvals, class confirmation by parents, and teacher pay from
-- confirmed classes. Apply AFTER 009. Additive and safe to run again.
-- Existing records are not changed, except that classes remember who taught them.
-- Teacher pay already saved on a class stays as it is.

-- True when a signed-in person who is not the owner is saving (not the import, not the website).
create or replace function public.needs_owner()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and coalesce(public.staff_role(), '') <> 'owner'
    and coalesce(current_setting('seedrix.importing', true), '') <> 'on';
$$;

-- ---------------------------------------------------------------------------
-- Classes: more statuses, who taught, how it was confirmed
-- ---------------------------------------------------------------------------
alter table public.classes drop constraint if exists classes_status_check;
alter table public.classes add constraint classes_status_check
  check (status in ('planned', 'done', 'confirmed', 'disputed', 'client_cancelled', 'teacher_cancelled', 'no_show'));
alter table public.classes
  add column if not exists teacher_id uuid references public.teachers (id),
  add column if not exists delivery_mode text check (delivery_mode is null or delivery_mode in ('home', 'online', 'centre')),
  add column if not exists confirmed_by text check (confirmed_by is null or confirmed_by in ('parent', 'owner')),
  add column if not exists confirmed_at timestamptz,
  add column if not exists confirm_note text,
  add column if not exists parent_note text;
-- Pay already saved on a class is kept as it is. Only on the first run: later rows can
-- hold pay that came from the rates.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'classes' and column_name = 'pay_by_owner') then
    alter table public.classes add column pay_by_owner boolean not null default false;
    update public.classes set pay_by_owner = true where teacher_pay is not null;
  end if;
end $$;
create index if not exists classes_teacher_idx on public.classes (teacher_id, status);
create index if not exists classes_payout_idx on public.classes (payout_id);

-- true when the payout was made from confirmed classes (pay_classes below)
alter table public.payouts add column if not exists from_classes boolean not null default false;

-- What one class pays: the rate table when the course has a class type and the owner has
-- saved a rate for it, else the teacher's own rate per class or per hour.
create or replace function public.class_rate(p_teacher uuid, p_enrolment uuid, p_date date, p_minutes integer)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(
    case when e.class_type is not null then public.teacher_class_rate(p_teacher, e.class_type, p_date) end,
    case when t.pay_unit = 'class' then t.rate_aed
      when t.pay_unit = 'hour' then round(t.rate_aed * p_minutes / 60.0, 2) end)
  from public.enrolments e left join public.teachers t on t.id = p_teacher where e.id = p_enrolment;
$$;
revoke all on function public.class_rate(uuid, uuid, date, integer) from public, anon, authenticated;

create or replace function public.class_pay_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  importing boolean := coalesce(current_setting('seedrix.importing', true), '') = 'on';
  confirming boolean := coalesce(current_setting('seedrix.confirming', true), '') = 'on';
  person boolean := auth.uid() is not null and not importing;
  own boolean := not public.needs_owner();
  en public.enrolments;
begin
  select * into en from public.enrolments where id = new.enrolment_id;
  if tg_op = 'INSERT' then
    new.teacher_id := coalesce(new.teacher_id, en.teacher_id);
    new.delivery_mode := coalesce(new.delivery_mode, en.delivery_mode);
    if not importing then new.payout_id := null; new.client_confirmed := false; end if;
    if new.teacher_pay is not null and (importing or own) then new.pay_by_owner := true; else new.pay_by_owner := false; end if;
  else
    new.teacher_id := coalesce(new.teacher_id, old.teacher_id, en.teacher_id);
    if importing and old.status in ('confirmed', 'disputed') then new.status := old.status; end if;
    if not importing and not confirming then new.payout_id := old.payout_id; new.client_confirmed := old.client_confirmed; end if;
    if old.payout_id is not null and new.payout_id is not null and not importing
       and (new.status, new.teacher_pay, new.teacher_id, new.enrolment_id, new.held_on, new.minutes)
         is distinct from (old.status, old.teacher_pay, old.teacher_id, old.enrolment_id, old.held_on, old.minutes) then
      raise exception 'This class was already paid. Void the payout first.';
    end if;
    if person and not confirming and not own and old.status in ('confirmed', 'disputed')
       and (new.status, new.teacher_id, new.enrolment_id, new.held_on, new.minutes)
         is distinct from (old.status, old.teacher_id, old.enrolment_id, old.held_on, old.minutes) then
      raise exception 'Only the owner can change a class the parent has answered.';
    end if;
    if new.teacher_pay is distinct from old.teacher_pay then
      new.pay_by_owner := (importing or own) and new.teacher_pay is not null;
    else
      new.pay_by_owner := old.pay_by_owner;
    end if;
  end if;

  -- confirmed only through the parent's link or confirm_classes()
  if person and not confirming and new.status in ('confirmed', 'disputed') and (tg_op = 'INSERT' or old.status <> new.status) then
    raise exception 'A class is confirmed by the parent''s link, or by the owner with a note.';
  end if;
  if not importing and not confirming then
    if tg_op = 'INSERT' then
      new.confirmed_by := null; new.confirmed_at := null; new.confirm_note := null; new.parent_note := null;
    else
      new.confirmed_by := old.confirmed_by; new.confirmed_at := old.confirmed_at; new.confirm_note := old.confirm_note; new.parent_note := old.parent_note;
      if old.status = 'confirmed' and new.status <> 'confirmed' then
        new.confirmed_by := null; new.confirmed_at := null; new.client_confirmed := false;
      end if;
    end if;
  end if;
  if person and new.held_on > (now() at time zone 'Asia/Dubai')::date and new.status in ('done', 'confirmed', 'no_show') then
    raise exception 'This class is in the future. Save it as planned.';
  end if;

  -- pay follows the rates until the class is confirmed; another amount is the owner's decision
  if new.status in ('client_cancelled', 'teacher_cancelled', 'no_show') and not new.pay_by_owner then
    new.teacher_pay := null;
  elsif not new.pay_by_owner and new.payout_id is null
     and (tg_op = 'INSERT' or old.status <> 'confirmed' or new.teacher_pay is distinct from old.teacher_pay or old.teacher_pay is null) then
    new.teacher_pay := public.class_rate(new.teacher_id, new.enrolment_id, new.held_on, new.minutes);
  end if;
  return new;
end;
$$;
drop trigger if exists classes_pay_guard on public.classes;
create trigger classes_pay_guard before insert or update on public.classes
  for each row execute function public.class_pay_guard();

-- classes logged before this keep the course's teacher
do $$ begin
  perform set_config('seedrix.importing', 'on', true);
  update public.classes c set teacher_id = e.teacher_id
    from public.enrolments e where e.id = c.enrolment_id and c.teacher_id is null and e.teacher_id is not null;
  perform set_config('seedrix.importing', 'off', true);
end $$;

-- ---------------------------------------------------------------------------
-- The parent's private link: shows and answers the classes of one course only
-- ---------------------------------------------------------------------------
create table if not exists public.class_links (
  id uuid primary key default gen_random_uuid(),
  enrolment_id uuid not null references public.enrolments (id),
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  locale text not null default 'en' check (locale in ('en', 'ar')),
  expires_at timestamptz not null default now() + interval '45 days',
  cancelled boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists class_links_enrolment_idx on public.class_links (enrolment_id, created_at desc);
drop trigger if exists class_links_meta on public.class_links;
create trigger class_links_meta before insert or update on public.class_links for each row execute function public.set_row_meta();
alter table public.class_links enable row level security;
revoke all on public.class_links from public, anon, authenticated;
grant select on public.class_links to authenticated;
drop policy if exists class_links_select on public.class_links;
create policy class_links_select on public.class_links for select to authenticated using (public.can_see_enrolment(enrolment_id));

-- A new link stops the older ones of the same course. p_locale null = only cancel.
create or replace function public.class_link_create(p_enrolment uuid, p_locale text)
returns text language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.is_staff() or not public.can_see_enrolment(p_enrolment) then raise exception 'Enrolment not found'; end if;
  update public.class_links set cancelled = true where enrolment_id = p_enrolment and not cancelled;
  if p_locale is not null then insert into public.class_links (enrolment_id, locale) values (p_enrolment, p_locale) returning token into t; end if;
  return t;
end;
$$;

create or replace function public.class_link_open(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('locale', l.locale,
    'state', case when l.cancelled then 'cancelled' when l.expires_at <= now() then 'expired' else 'open' end,
    'course', case when not l.cancelled and l.expires_at > now() then e.course end,
    'package_classes', case when not l.cancelled and l.expires_at > now() then e.classes end,
    'classes', case when not l.cancelled and l.expires_at > now() then coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'held_on', c.held_on, 'minutes', c.minutes, 'mode', c.delivery_mode, 'status', c.status) order by c.held_on, c.id)
      from public.classes c where c.enrolment_id = l.enrolment_id), '[]') else '[]' end)
  from public.class_links l join public.enrolments e on e.id = l.enrolment_id
  where l.token = p_token and length(p_token) = 64;
$$;

-- Confirm or dispute. Returns false when the link or the class can't be answered.
create or replace function public.class_link_answer(p_token text, p_class uuid, p_ok boolean, p_note text)
returns boolean language plpgsql security definer set search_path = public as $$
declare done uuid;
begin
  perform set_config('seedrix.confirming', 'on', true);
  update public.classes c set
    status = case when p_ok then 'confirmed' else 'disputed' end, client_confirmed = p_ok,
    confirmed_by = case when p_ok then 'parent' end, confirmed_at = case when p_ok then now() end,
    parent_note = coalesce(nullif(left(trim(p_note), 500), ''), c.parent_note)
  from public.class_links l
  where l.token = p_token and length(p_token) = 64 and not l.cancelled and l.expires_at > now()
    and c.id = p_class and c.enrolment_id = l.enrolment_id and c.payout_id is null
    and (c.status = 'done' or (c.status = 'disputed' and p_ok))
  returning c.id into done;
  perform set_config('seedrix.confirming', 'off', true);
  return done is not null;
end;
$$;

-- The owner confirms by hand, with a note.
create or replace function public.confirm_classes(p_ids uuid[], p_note text)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if coalesce(public.staff_role(), '') <> 'owner' then raise exception 'Only the owner can confirm classes by hand.'; end if;
  if length(trim(coalesce(p_note, ''))) = 0 then raise exception 'Write a short note first.'; end if;
  perform set_config('seedrix.confirming', 'on', true);
  update public.classes set status = 'confirmed', confirmed_by = 'owner', confirmed_at = now(), confirm_note = trim(p_note)
  where id = any (p_ids) and status in ('done', 'disputed');
  get diagnostics n = row_count;
  perform set_config('seedrix.confirming', 'off', true);
  if n = 0 then raise exception 'None of these classes is waiting to be confirmed.'; end if;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Teacher pay from confirmed classes. One payout can cover several courses, so it
-- matches one bank transfer.
-- ---------------------------------------------------------------------------
create or replace function public.pay_classes(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  ids uuid[]; t public.teachers; total numeric; n int; en uuid; pid uuid;
begin
  if coalesce(public.staff_role(), '') <> 'owner' then raise exception 'The owner has to approve this teacher payout.'; end if;
  select array_agg(distinct x::uuid) into ids from jsonb_array_elements_text(p -> 'classes') x;
  select * into t from public.teachers where id = (p ->> 'teacher_id')::uuid;
  if t.id is null then raise exception 'Choose the teacher.'; end if;
  perform 1 from public.classes where id = any (ids) for update;
  select count(*), sum(teacher_pay), case when count(distinct enrolment_id) = 1 then min(enrolment_id::text)::uuid end into n, total, en
    from public.classes where id = any (ids) and teacher_id = t.id and status = 'confirmed' and payout_id is null and teacher_pay is not null;
  if n = 0 or n is distinct from cardinality(ids) then
    raise exception 'Some of these classes are not confirmed, have no pay, or were already paid. Reload the page.';
  end if;
  if total is distinct from (p ->> 'amount')::numeric then raise exception 'The pay for these classes changed to AED %. Ask again.', total; end if;
  if total <= 0 then raise exception 'There is nothing to pay for these classes.'; end if;
  perform set_config('seedrix.confirming', 'on', true);
  insert into public.payouts (paid_on, type, payee, teacher_id, amount, method, note, enrolment_id, bank_ref, from_classes)
  values ((p ->> 'paid_on')::date, 'teacher', t.name, t.id, total, 'bank_transfer', coalesce(nullif(trim(p ->> 'note'), ''), n || ' class(es)'), en, p ->> 'bank_ref', true)
  returning id into pid;
  update public.classes set payout_id = pid where id = any (ids);
  perform set_config('seedrix.confirming', 'off', true);
  return pid;
end;
$$;

-- A voided payout releases its classes, so they can be paid again.
create or replace function public.payout_release_classes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.void and not old.void and new.from_classes then
    perform set_config('seedrix.confirming', 'on', true);
    update public.classes set payout_id = null where payout_id = new.id;
    perform set_config('seedrix.confirming', 'off', true);
  end if;
  return null;
end;
$$;
drop trigger if exists payouts_release_classes on public.payouts;
create trigger payouts_release_classes after update of void on public.payouts
  for each row execute function public.payout_release_classes();

-- ---------------------------------------------------------------------------
-- What needs the owner. Everyone else sends a request (request_approval below).
-- The word OWNER_APPROVAL in the hint tells the app to offer that.
-- ---------------------------------------------------------------------------
create or replace function public.payout_owner_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  importing boolean := coalesce(current_setting('seedrix.importing', true), '') = 'on';
  controlled text[] := array['teacher', 'commission', 'refund'];
  -- naming an old payout loaded from the workbook: the money already left
  naming boolean := tg_op = 'UPDATE' and old.type = 'unconfirmed' and old.external_ref !~ '-C[0-9]+$' and new.amount = old.amount;
  touched boolean;
begin
  if importing then return new; end if;
  if tg_op = 'INSERT' then
    if new.from_classes and coalesce(current_setting('seedrix.confirming', true), '') <> 'on' then new.from_classes := false; end if;
  else
    new.from_classes := old.from_classes;
    if old.from_classes and (new.amount <> old.amount or new.type <> old.type or new.teacher_id is distinct from old.teacher_id) then
      raise exception 'This payout was made from confirmed classes. Void it and pay the classes again.';
    end if;
    if old.from_classes and old.void and not new.void then raise exception 'Its classes were released. Pay the classes again instead.'; end if;
  end if;
  touched := tg_op = 'INSERT' or (new.type, new.amount, new.payee, new.teacher_id, new.staff_id, new.client_payment_id) is distinct from
      (old.type, old.amount, old.payee, old.teacher_id, old.staff_id, old.client_payment_id) or (old.void and not new.void);
  if new.void or not touched or naming then return new; end if;
  if (new.type = any (controlled) or (tg_op = 'UPDATE' and old.type = any (controlled))) and public.needs_owner() then
    raise exception 'The owner has to approve this payout.' using hint = 'OWNER_APPROVAL';
  end if;
  -- teachers are paid from confirmed classes; courses paid for before the pay rules can still be settled by payment
  if new.type = 'teacher' and not new.from_classes and (tg_op = 'INSERT' or old.type <> 'teacher' or new.amount > old.amount)
     and not exists (select 1 from public.client_payments p where p.id = new.client_payment_id and p.pay_rule_id is null) then
    raise exception 'Teachers are paid from confirmed classes. Open the teacher''s page and choose the classes to pay.';
  end if;
  return new;
end;
$$;
drop trigger if exists payouts_owner_guard on public.payouts;
create trigger payouts_owner_guard before insert or update on public.payouts
  for each row execute function public.payout_owner_guard();

-- The confirmed list price for a course, in proportion to its number of classes.
create or replace function public.list_price(p_package text, p_classes integer)
returns numeric language sql stable security definer set search_path = public as $$
  select case when l.classes is null or p_classes is null then l.price_aed else round(l.price_aed * p_classes / l.classes, 2) end
  from public.price_list l where l.code = p_package and l.confirmed;
$$;
revoke all on function public.list_price(text, integer) from public, anon;
grant execute on function public.list_price(text, integer) to authenticated;

create or replace function public.enrolment_owner_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare lp numeric;
begin
  if not public.needs_owner() or new.agreed_fee is null or coalesce(current_setting('seedrix.settling', true), '') = 'on' then return new; end if;
  if tg_op = 'UPDATE' and (new.agreed_fee, new.classes, new.package_code) is not distinct from (old.agreed_fee, old.classes, old.package_code) then return new; end if;
  lp := public.list_price(new.package_code, new.classes);
  if lp is null then
    raise exception 'This price is not from the price list. The owner has to approve it.' using hint = 'OWNER_APPROVAL';
  elsif new.agreed_fee < lp then
    raise exception 'This is below the list price of AED %. The owner has to approve the discount.', lp using hint = 'OWNER_APPROVAL';
  end if;
  return new;
end;
$$;
drop trigger if exists enrolments_owner_guard on public.enrolments;
create trigger enrolments_owner_guard before insert or update on public.enrolments
  for each row execute function public.enrolment_owner_guard();

-- A student's fee follows their courses; typing a lower one is a discount too.
create or replace function public.student_fee_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if pg_trigger_depth() = 1 and public.needs_owner() and new.agreed_fee < old.agreed_fee then
    raise exception 'A lower fee is a discount, so the owner has to change it.';
  end if;
  return new;
end;
$$;
drop trigger if exists students_fee_guard on public.students;
create trigger students_fee_guard before update of agreed_fee on public.students
  for each row execute function public.student_fee_guard();

create or replace function public.teacher_owner_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.needs_owner() then return new; end if;
  if tg_op = 'INSERT' then
    if new.status = 'active' then raise exception 'The owner has to approve a new teacher.' using hint = 'OWNER_APPROVAL'; end if;
    if new.rate_aed is not null then raise exception 'The owner has to approve the pay rate.' using hint = 'OWNER_APPROVAL'; end if;
    return new;
  end if;
  if new.status = 'active' and old.status <> 'active' then raise exception 'The owner has to approve this teacher.' using hint = 'OWNER_APPROVAL'; end if;
  if (new.rate_aed, new.pay_unit) is distinct from (old.rate_aed, old.pay_unit) then
    raise exception 'The owner has to approve the pay rate.' using hint = 'OWNER_APPROVAL';
  end if;
  -- the first bank details of a teacher who is not active yet come from their own form
  if (new.iban, new.bank_name) is distinct from (old.iban, old.bank_name) and not (old.iban is null and old.status = 'onboarding') then
    raise exception 'The owner has to approve a change of bank details.' using hint = 'OWNER_APPROVAL';
  end if;
  return new;
end;
$$;
drop trigger if exists teachers_owner_guard on public.teachers;
create trigger teachers_owner_guard before insert or update on public.teachers
  for each row execute function public.teacher_owner_guard();

-- New matches only with approved teachers.
create or replace function public.teacher_match_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare t public.teachers;
begin
  if new.teacher_id is null or coalesce(current_setting('seedrix.importing', true), '') = 'on' then return new; end if;
  if tg_op = 'UPDATE' and new.teacher_id is not distinct from old.teacher_id then return new; end if;
  select * into t from public.teachers where id = new.teacher_id;
  if t.status <> 'active' then raise exception '% is not an approved, active teacher yet.', t.name; end if;
  return new;
end;
$$;
drop trigger if exists enrolments_teacher_match on public.enrolments;
create trigger enrolments_teacher_match before insert or update of teacher_id on public.enrolments
  for each row execute function public.teacher_match_guard();
drop trigger if exists students_teacher_match on public.students;
create trigger students_teacher_match before insert or update of teacher_id on public.students
  for each row execute function public.teacher_match_guard();

-- ---------------------------------------------------------------------------
-- Requests to the owner
-- ---------------------------------------------------------------------------
create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('teacher', 'teacher_rate', 'iban', 'discount', 'refund', 'teacher_payout', 'commission_payout')),
  target_table text not null check (target_table in ('teachers', 'enrolments', 'payouts', 'classes')),
  -- null when the request adds something new
  target_id uuid,
  payload jsonb not null,
  -- the values when it was asked, so an old request can't overwrite a newer change
  before jsonb,
  reason text not null check (length(trim(reason)) > 0),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'rejected', 'cancelled')),
  requested_by uuid not null,
  decided_by uuid,
  decided_at timestamptz,
  decision_note text,
  result_id uuid,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists approvals_status_idx on public.approvals (status, created_at desc);
drop trigger if exists approvals_meta on public.approvals;
create trigger approvals_meta before insert or update on public.approvals for each row execute function public.set_row_meta();
drop trigger if exists approvals_audit on public.approvals;
create trigger approvals_audit after insert or update on public.approvals for each row execute function public.audit_row();
alter table public.approvals enable row level security;
revoke all on public.approvals from public, anon, authenticated;
grant select on public.approvals to authenticated;
drop policy if exists approvals_select on public.approvals;
create policy approvals_select on public.approvals for select to authenticated using (public.is_manager());

-- The fields a request may carry, per table. Anything else is dropped.
create or replace function public.approval_fields(p_table text)
returns text[] language sql immutable as $$
  select case p_table
    when 'payouts' then array['paid_on', 'type', 'payee', 'teacher_id', 'staff_id', 'amount', 'client_payment_id', 'method', 'note', 'enrolment_id', 'sent_through', 'bank_ref', 'confirmed_by', 'proof', 'overpay_confirmed', 'void']
    when 'enrolments' then array['student_id', 'teacher_id', 'rep_id', 'course', 'delivery_mode', 'start_date', 'classes', 'class_type', 'package_code', 'agreed_fee', 'teacher_due', 'commission_due', 'status', 'next_payment_date', 'schedule', 'notes']
    when 'teachers' then array['name', 'nationality', 'languages', 'subjects', 'curricula', 'grade_range', 'emirate', 'areas', 'delivery_modes', 'availability', 'bio', 'status', 'phone', 'email', 'rate_aed', 'pay_unit', 'rate_note', 'bank_name', 'iban', 'rating', 'notes']
    when 'classes' then array['teacher_id', 'classes', 'paid_on', 'amount', 'note', 'bank_ref'] end;
$$;

create or replace function public.request_approval(p_kind text, p_table text, p_target uuid, p_payload jsonb, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare d jsonb; cur jsonb; rid uuid;
begin
  if not public.is_manager() then raise exception 'Only an admin or the owner can do this.'; end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'Write the reason for the owner first.'; end if;
  select jsonb_object_agg(key, value) into d from jsonb_each(p_payload) where key = any (public.approval_fields(p_table));
  if d is null then raise exception 'Nothing to approve.'; end if;
  if p_target is not null then
    execute format('select to_jsonb(t) from public.%I t where id = $1', p_table) into cur using p_target;
    if cur is null then raise exception 'That record was not found.'; end if;
    -- keep only what would change
    select jsonb_object_agg(n.key, n.value), jsonb_object_agg(n.key, cur -> n.key) into d, cur
      from jsonb_each(d) n where n.value is distinct from cur -> n.key;
    if d is null then raise exception 'Nothing was changed.'; end if;
    if exists (select 1 from public.approvals where status = 'waiting' and target_table = p_table and target_id = p_target) then
      raise exception 'A request about this record is already waiting for the owner.';
    end if;
  end if;
  insert into public.approvals (kind, target_table, target_id, payload, before, reason, requested_by)
  values (p_kind, p_table, p_target, d, cur, trim(p_reason), auth.uid()) returning id into rid;
  return rid;
end;
$$;

-- The owner decides. Approving saves the change in the same step, with every other
-- check still running (bank match, confirmed classes, no cash).
create or replace function public.decide_approval(p_id uuid, p_approve boolean, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare a public.approvals; cur jsonb; rid uuid; cols text; k text;
begin
  select * into a from public.approvals where id = p_id for update;
  if a.id is null or not public.is_manager() then raise exception 'Request not found.'; end if;
  if a.status <> 'waiting' then raise exception 'This request was already decided.'; end if;
  if coalesce(public.staff_role(), '') <> 'owner' then
    -- the person who asked can take it back, nothing more
    if p_approve or a.requested_by <> auth.uid() then raise exception 'Only the owner can decide.'; end if;
    update public.approvals set status = 'cancelled', decided_by = auth.uid(), decided_at = now(), decision_note = nullif(trim(p_note), '') where id = p_id;
    return null;
  end if;
  if not p_approve then
    if length(trim(coalesce(p_note, ''))) = 0 then raise exception 'Write why, so the person who asked knows.'; end if;
    update public.approvals set status = 'rejected', decided_by = auth.uid(), decided_at = now(), decision_note = trim(p_note) where id = p_id;
    return null;
  end if;
  if a.target_table = 'classes' then
    rid := public.pay_classes(a.payload);
  else
    select string_agg(quote_ident(key), ', ') into cols from jsonb_object_keys(a.payload) key;
    if a.target_id is null then
      execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1) returning id', a.target_table, cols, cols, a.target_table)
        into rid using a.payload;
    else
      execute format('select to_jsonb(t) from public.%I t where id = $1 for update', a.target_table) into cur using a.target_id;
      for k in select jsonb_object_keys(a.before) loop
        if cur -> k is distinct from a.before -> k then raise exception 'This record changed after the request (%). Reject it and ask for a new one.', replace(k, '_', ' '); end if;
      end loop;
      execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I, $1) r where t.id = $2', a.target_table,
        (select string_agg(format('%I = r.%I', key, key), ', ') from jsonb_object_keys(a.payload) key), a.target_table) using a.payload, a.target_id;
      rid := a.target_id;
    end if;
  end if;
  update public.approvals set status = 'approved', decided_by = auth.uid(), decided_at = now(), decision_note = nullif(trim(p_note), ''), result_id = rid where id = p_id;
  return rid;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array['class_link_create(uuid, text)', 'confirm_classes(uuid[], text)', 'pay_classes(jsonb)',
    'request_approval(text, text, uuid, jsonb, text)', 'decide_approval(uuid, boolean, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['class_link_open(text)', 'class_link_answer(text, uuid, boolean, text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
