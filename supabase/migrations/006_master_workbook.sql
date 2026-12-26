-- 006: courses (enrolments), class log, onboarding checks, open questions, and a
-- one-transaction import of the master workbook (preview first, owner only).
-- Apply AFTER 005. Additive: no existing row is deleted. Safe to run again.

-- ---------------------------------------------------------------------------
-- New columns on existing tables
-- ---------------------------------------------------------------------------
alter table public.clients
  add column if not exists external_ref text,
  add column if not exists name_ar text,
  add column if not exists payer_names text,
  add column if not exists onboarding_done boolean not null default false,
  add column if not exists terms_accepted boolean not null default false,
  add column if not exists terms_accepted_on date,
  add column if not exists payment_link_only boolean not null default false;

alter table public.students
  add column if not exists external_ref text,
  add column if not exists date_of_birth date,
  add column if not exists goal text,
  add column if not exists learning_needs text,
  add column if not exists emergency_contact text,
  add column if not exists consent_signed boolean not null default false;

alter table public.teachers
  add column if not exists external_ref text,
  add column if not exists name_ar text,
  add column if not exists form_received boolean not null default false,
  add column if not exists id_checked boolean not null default false,
  add column if not exists qualification_checked boolean not null default false,
  add column if not exists clearance_checked boolean not null default false,
  add column if not exists demo_passed boolean not null default false,
  add column if not exists contract_signed boolean not null default false,
  add column if not exists bank_details_saved boolean not null default false,
  add column if not exists onboarded_on date,
  add column if not exists owner_approved boolean not null default false;

alter table public.leads add column if not exists external_ref text;

-- ---------------------------------------------------------------------------
-- Enrolments: one row per course sold or renewed
-- ---------------------------------------------------------------------------
create table if not exists public.enrolments (
  id uuid primary key default gen_random_uuid(),
  external_ref text,
  student_id uuid not null references public.students (id),
  teacher_id uuid references public.teachers (id),
  rep_id uuid references public.staff (id),
  students_label text,
  course text,
  delivery_mode text check (delivery_mode is null or delivery_mode in ('home', 'online', 'centre')),
  start_date date,
  classes integer check (classes is null or classes >= 0),
  agreed_fee numeric(12, 2) check (agreed_fee is null or agreed_fee >= 0),
  teacher_due numeric(12, 2) check (teacher_due is null or teacher_due >= 0),
  commission_due numeric(12, 2) check (commission_due is null or commission_due >= 0),
  workbook_paid numeric(12, 2),
  status text not null default 'active'
    check (status in ('not_started', 'active', 'paused', 'finished', 'cancelled', 'unconfirmed')),
  next_payment_date date,
  schedule text,
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists enrolments_student_idx on public.enrolments (student_id);

alter table public.client_payments
  add column if not exists external_ref text,
  add column if not exists enrolment_id uuid references public.enrolments (id),
  -- commission agreed before the CRM existed; null = worked out from sales_pct
  add column if not exists commission_fixed numeric(12, 2) check (commission_fixed is null or commission_fixed >= 0);
create index if not exists client_payments_enrolment_idx on public.client_payments (enrolment_id);

alter table public.payouts
  add column if not exists external_ref text,
  add column if not exists enrolment_id uuid references public.enrolments (id),
  add column if not exists bank_ref text,
  add column if not exists sent_through text,
  add column if not exists match_label text,
  add column if not exists match_reason text,
  add column if not exists confirmed_detail text,
  add column if not exists confirmed_by text,
  add column if not exists proof text;
create index if not exists payouts_enrolment_idx on public.payouts (enrolment_id);
alter table public.payouts drop constraint if exists payouts_type_check;
alter table public.payouts add constraint payouts_type_check
  check (type in ('teacher', 'commission', 'refund', 'other', 'unconfirmed'));

-- ---------------------------------------------------------------------------
-- Class log
-- ---------------------------------------------------------------------------
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  external_ref text,
  enrolment_id uuid not null references public.enrolments (id),
  held_on date not null,
  class_no integer check (class_no is null or class_no > 0),
  students_present integer check (students_present is null or students_present >= 0),
  minutes integer check (minutes is null or minutes > 0),
  status text not null default 'done' check (status in ('done', 'client_cancelled', 'teacher_cancelled', 'no_show')),
  teacher_confirmed boolean not null default false,
  client_confirmed boolean not null default false,
  teacher_pay numeric(12, 2) check (teacher_pay is null or teacher_pay >= 0),
  payout_id uuid references public.payouts (id),
  notes text,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists classes_enrolment_idx on public.classes (enrolment_id, held_on);

-- ---------------------------------------------------------------------------
-- Questions the team still has to answer about old records
-- ---------------------------------------------------------------------------
create table if not exists public.record_questions (
  id uuid primary key default gen_random_uuid(),
  external_ref text,
  topic text,
  record_ref text,
  question text not null,
  amount numeric(12, 2),
  who text,
  answer text,
  answered_by text,
  answered_on date,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- ---------------------------------------------------------------------------
-- Permanent IDs. Workbook IDs look like CL-001. Records first created in the
-- CRM get CL-C0001, so the two can never collide.
-- ---------------------------------------------------------------------------
create sequence if not exists public.external_ref_seq;
grant usage on sequence public.external_ref_seq to authenticated, service_role;

create or replace function public.assign_external_ref()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.external_ref is null then
      new.external_ref := tg_argv[0] || '-C' || lpad(nextval('public.external_ref_seq')::text, 4, '0');
    end if;
  elsif new.external_ref is null or coalesce(current_setting('seedrix.importing', true), '') <> 'on' then
    new.external_ref := coalesce(old.external_ref, tg_argv[0] || '-C' || lpad(nextval('public.external_ref_seq')::text, 4, '0'));
  end if;
  return new;
end;
$$;

do $$
declare
  t record;
begin
  for t in select * from (values
    ('clients', 'CL'), ('students', 'ST'), ('teachers', 'TE'), ('leads', 'LD'), ('enrolments', 'EN'),
    ('client_payments', 'PAY'), ('payouts', 'OUT'), ('classes', 'CLS'), ('record_questions', 'Q')) v(tbl, prefix)
  loop
    execute format('update public.%I set external_ref = %L || lpad(nextval(''public.external_ref_seq'')::text, 4, ''0'') where external_ref is null', t.tbl, t.prefix || '-C');
    execute format('create unique index if not exists %I on public.%I (external_ref)', t.tbl || '_external_ref_key', t.tbl);
    execute format('drop trigger if exists %I on public.%I', t.tbl || '_external_ref', t.tbl);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.assign_external_ref(%L)', t.tbl || '_external_ref', t.tbl, t.prefix);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Money split: unchanged for new payments; imported payments keep the
-- commission that was agreed at the time. Same as 005 plus commission_fixed.
-- ---------------------------------------------------------------------------
create or replace function public.client_payment_split()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  importing boolean := coalesce(current_setting('seedrix.importing', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    select s.sales_pct into new.sales_pct from public.settings s where s.id;
    new.sales_pct := coalesce(new.sales_pct, 80);
    if not importing then new.commission_fixed := null; end if;
    -- sales always earn the commission on payments they record for their students
    if auth.uid() is not null and public.staff_role() = 'sales' then
      new.rep_id := public.staff_id();
    end if;
  else
    new.sales_pct := old.sales_pct;
    new.invoice_id := coalesce(new.invoice_id, old.invoice_id);
    -- a corrected amount or teacher share is recalculated with the payment's own %
    new.commission_fixed := case
      when new.amount = old.amount and new.teacher_share = old.teacher_share then old.commission_fixed
      else null end;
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
    new.commission_fixed := null;
    new.commission := 0;
    new.academy := 0;
    return new;
  end if;
  if new.teacher_share > new.amount then
    raise exception 'Teacher share (%) cannot exceed the payment amount (%)', new.teacher_share, new.amount;
  end if;
  new.commission := coalesce(new.commission_fixed, round((new.amount - new.teacher_share) * new.sales_pct / 100, 2));
  new.academy := new.amount - new.teacher_share - new.commission;
  return new;
end;
$$;

-- A payment belongs to a course of the same student. When the student has exactly
-- one active course, new payments (including online ones) are linked to it.
create or replace function public.client_payment_enrolment()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.enrolment_id is not null then
    if not exists (select 1 from public.enrolments e where e.id = new.enrolment_id and e.student_id = new.student_id) then
      raise exception 'That enrolment belongs to another student';
    end if;
  elsif tg_op = 'INSERT' then
    select min(e.id::text)::uuid into new.enrolment_id from public.enrolments e
    where e.student_id = new.student_id and e.status = 'active' having count(*) = 1;
  end if;
  return new;
end;
$$;
drop trigger if exists client_payments_enrolment on public.client_payments;
create trigger client_payments_enrolment before insert or update of enrolment_id, student_id on public.client_payments
  for each row execute function public.client_payment_enrolment();

-- A student's agreed fee is the total of their courses, once they have any.
create or replace function public.enrolment_fee_sync()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  s uuid;
begin
  foreach s in array (case when tg_op = 'UPDATE' then array[new.student_id, old.student_id] else array[new.student_id] end) loop
    update public.students set agreed_fee = coalesce((
      select sum(e.agreed_fee) from public.enrolments e
      where e.student_id = s and e.status not in ('not_started', 'unconfirmed')), 0)
    where id = s and agreed_fee is distinct from coalesce((
      select sum(e.agreed_fee) from public.enrolments e
      where e.student_id = s and e.status not in ('not_started', 'unconfirmed')), 0);
  end loop;
  return null;
end;
$$;
drop trigger if exists enrolments_fee_sync on public.enrolments;
create trigger enrolments_fee_sync after insert or update on public.enrolments
  for each row execute function public.enrolment_fee_sync();

-- Only the owner can approve a teacher.
create or replace function public.teacher_approval_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and coalesce(public.staff_role(), '') <> 'owner' then
    new.owner_approved := case when tg_op = 'UPDATE' then old.owner_approved else false end;
  end if;
  return new;
end;
$$;
drop trigger if exists teachers_approval_guard on public.teachers;
create trigger teachers_approval_guard before insert or update on public.teachers
  for each row execute function public.teacher_approval_guard();

-- Sales can log classes, but not set teacher pay or link a payout.
create or replace function public.class_pay_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_manager() then
    new.teacher_pay := case when tg_op = 'UPDATE' then old.teacher_pay end;
    new.payout_id := case when tg_op = 'UPDATE' then old.payout_id end;
  end if;
  return new;
end;
$$;
drop trigger if exists classes_pay_guard on public.classes;
create trigger classes_pay_guard before insert or update on public.classes
  for each row execute function public.class_pay_guard();

-- ---------------------------------------------------------------------------
-- Row metadata, audit log and permissions for the new tables
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['enrolments', 'classes', 'record_questions'] loop
    execute format('drop trigger if exists %I_meta on public.%I', t, t);
    execute format('create trigger %I_meta before insert or update on public.%I for each row execute function public.set_row_meta()', t, t);
    execute format('drop trigger if exists %I_audit on public.%I', t, t);
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.audit_row()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

create or replace function public.can_see_enrolment(p_enrolment uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_manager()
      or exists (select 1 from public.enrolments e where e.id = p_enrolment and public.can_see_student(e.student_id));
$$;
revoke all on function public.can_see_enrolment(uuid) from public, anon;
grant execute on function public.can_see_enrolment(uuid) to authenticated, service_role;

drop policy if exists enrolments_select on public.enrolments;
create policy enrolments_select on public.enrolments for select to authenticated using (public.can_see_student(student_id));
drop policy if exists enrolments_insert on public.enrolments;
create policy enrolments_insert on public.enrolments for insert to authenticated with check (public.is_manager());
drop policy if exists enrolments_update on public.enrolments;
create policy enrolments_update on public.enrolments for update to authenticated using (public.is_manager()) with check (public.is_manager());

drop policy if exists classes_select on public.classes;
create policy classes_select on public.classes for select to authenticated using (public.can_see_enrolment(enrolment_id));
drop policy if exists classes_insert on public.classes;
create policy classes_insert on public.classes for insert to authenticated with check (public.can_see_enrolment(enrolment_id));
drop policy if exists classes_update on public.classes;
create policy classes_update on public.classes for update to authenticated
  using (public.can_see_enrolment(enrolment_id)) with check (public.can_see_enrolment(enrolment_id));

drop policy if exists record_questions_select on public.record_questions;
create policy record_questions_select on public.record_questions for select to authenticated using (public.is_manager());
drop policy if exists record_questions_insert on public.record_questions;
create policy record_questions_insert on public.record_questions for insert to authenticated with check (public.is_manager());
drop policy if exists record_questions_update on public.record_questions;
create policy record_questions_update on public.record_questions for update to authenticated
  using (public.is_manager()) with check (public.is_manager());

-- ---------------------------------------------------------------------------
-- Import helpers (not callable from the API)
-- ---------------------------------------------------------------------------
create or replace function public.import_ref_id(p_table text, p_ref text)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare r uuid;
begin
  if p_ref is null then return null; end if;
  execute format('select id from public.%I where external_ref = $1', p_table) into r using p_ref;
  return r;
end;
$$;

-- Insert a row, or fill/update an existing one. Empty workbook cells never erase
-- a CRM value. Without p_overwrite, a different CRM value is kept and reported.
create or replace function public.import_upsert(p_table text, p_id uuid, p_data jsonb, p_overwrite boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  d jsonb := jsonb_strip_nulls(p_data);
  cur jsonb; typed jsonb; k text; cols text; new_id uuid;
  sets text[] := '{}'; changed text[] := '{}'; kept text[] := '{}';
begin
  if p_id is null then
    select string_agg(quote_ident(key), ', ') into cols from jsonb_object_keys(d) key;
    execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1) returning id',
      p_table, cols, cols, p_table) into new_id using d;
    return jsonb_build_object('id', new_id, 'action', 'new', 'detail', '');
  end if;
  execute format('select to_jsonb(t) from public.%I t where id = $1', p_table) into cur using p_id;
  execute format('select to_jsonb(r) from jsonb_populate_record(null::public.%I, $1) r', p_table) into typed using d;
  for k in select jsonb_object_keys(d) loop
    if cur -> k is not distinct from typed -> k then continue; end if;
    -- a "No" in the workbook never un-ticks a check made in the CRM
    if typed -> k = 'false'::jsonb then continue; end if;
    if k = 'external_ref' or cur -> k = 'null'::jsonb or cur -> k = 'false'::jsonb or p_overwrite then
      sets := sets || format('%I = r.%I', k, k);
      if k <> 'external_ref' then
        changed := changed || case when k like '%\_id' then format('%s updated', replace(left(k, -3), 'rep', 'sales rep'))
          else format('%s: %s → %s', replace(k, '_', ' '), coalesce(nullif(cur ->> k, ''), 'empty'), typed ->> k) end;
      end if;
    else
      kept := kept || case when k like '%\_id' then format('%s is different in the CRM', replace(left(k, -3), 'rep', 'sales rep'))
        else format('%s: CRM has %s, workbook has %s', replace(k, '_', ' '), cur ->> k, typed ->> k) end;
    end if;
  end loop;
  if cardinality(sets) > 0 then
    execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I, $1) r where t.id = $2',
      p_table, array_to_string(sets, ', '), p_table) using d, p_id;
  end if;
  return jsonb_build_object('id', p_id,
    'action', case when cardinality(kept) > 0 then 'different' when cardinality(changed) > 0 then 'changed' else 'unchanged' end,
    'detail', array_to_string(changed || kept, '; '));
end;
$$;

create or replace function public.import_phone_match(p_table text, p_phone text)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare
  key text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9);
  r uuid;
begin
  if length(key) < 9 then return null; end if;
  -- only records that did not come from the workbook (IDs with -C)
  execute format('select id from public.%I where external_ref ~ ''-C[0-9]+$'' and right(regexp_replace(coalesce(phone, ''''), ''\D'', '''', ''g''), 9) = $1 order by created_at limit 1', p_table)
    into r using key;
  return r;
end;
$$;

create or replace function public.import_staff_id(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare r uuid;
begin
  if coalesce(trim(p_name), '') = '' then return null; end if;
  select id into r from public.staff
  where lower(full_name) = lower(trim(p_name)) or lower(split_part(full_name, ' ', 1)) = lower(trim(p_name))
  order by (lower(full_name) = lower(trim(p_name))) desc, active desc, created_at limit 1;
  if r is null then
    insert into public.staff (full_name, role) values (trim(p_name), 'sales') returning id into r;
  end if;
  return r;
end;
$$;

revoke all on function public.import_ref_id(text, text) from public, anon, authenticated;
revoke all on function public.import_upsert(text, uuid, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.import_phone_match(text, text) from public, anon, authenticated;
revoke all on function public.import_staff_id(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The import. p_commit = false does all the work, then rolls it back and
-- returns the same report, so the preview is exactly what will happen.
-- ---------------------------------------------------------------------------
create or replace function public.import_master_workbook(p jsonb, p_overwrite boolean default false, p_commit boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  report jsonb := '[]'; r jsonb; x jsonb; d jsonb; res jsonb;
  ref text; rid uuid; cid uuid; sid uuid; tid uuid; eid uuid; pid uuid; repid uuid;
  en public.enrolments; amt numeric; tot numeric; last_ref text; share numeric; com numeric;
  due numeric; st text; typ text; ln record; old_type text;
begin
  if auth.uid() is null or coalesce(public.staff_role(), '') <> 'owner' then
    raise exception 'Only the owner can import a workbook';
  end if;
  if not pg_try_advisory_xact_lock(hashtext('import_master_workbook')) then
    raise exception 'Another import is running. Try again in a minute.';
  end if;

  begin
    perform set_config('seedrix.importing', 'on', true);

    for r in select * from jsonb_array_elements(coalesce(p -> 'teachers', '[]')) loop
      ref := r ->> 'external_ref';
      rid := coalesce(public.import_ref_id('teachers', ref), public.import_phone_match('teachers', r ->> 'phone'));
      res := public.import_upsert('teachers', rid, r, p_overwrite);
      report := report || jsonb_build_object('tab', 'Teachers', 'ref', ref, 'name', r ->> 'name', 'action', res ->> 'action', 'detail', res ->> 'detail');
    end loop;

    for r in select * from jsonb_array_elements(coalesce(p -> 'clients', '[]')) loop
      ref := r ->> 'external_ref';
      d := (r - 'rep') || jsonb_build_object('rep_id', public.import_staff_id(r ->> 'rep'));
      rid := coalesce(public.import_ref_id('clients', ref), public.import_phone_match('clients', r ->> 'phone'));
      res := public.import_upsert('clients', rid, d, p_overwrite);
      report := report || jsonb_build_object('tab', 'Clients', 'ref', ref, 'name', r ->> 'name', 'action', res ->> 'action', 'detail', res ->> 'detail');
    end loop;

    for r in select * from jsonb_array_elements(coalesce(p -> 'students', '[]')) loop
      ref := r ->> 'external_ref';
      cid := public.import_ref_id('clients', r ->> 'client_ref');
      if cid is null then
        report := report || jsonb_build_object('tab', 'Students', 'ref', ref, 'name', r ->> 'name', 'action', 'rejected', 'detail', 'Client ID ' || coalesce(r ->> 'client_ref', 'is empty') || ' was not found');
        continue;
      end if;
      rid := public.import_ref_id('students', ref);
      if rid is null then
        -- a student the CRM already holds for this client
        select s.id into rid from public.students s where s.client_id = cid and s.external_ref ~ '-C[0-9]+$' order by s.created_at limit 1;
      end if;
      d := r - 'client_ref' - 'name' || jsonb_build_object('client_id', cid);
      if r ->> 'name' is not null then
        d := d || jsonb_build_object('name', r ->> 'name');
      elsif rid is null then
        d := d || jsonb_build_object('name', (select name from public.clients where id = cid) || ' (student name needed)');
      end if;
      if rid is null then
        d := d || (select jsonb_build_object('rep_id', c.rep_id, 'phone', c.phone, 'payer_name', c.payer_names) from public.clients c where c.id = cid);
      end if;
      res := public.import_upsert('students', rid, d,
        p_overwrite or exists (select 1 from public.students where id = rid and name like '%(student name needed)'));
      report := report || jsonb_build_object('tab', 'Students', 'ref', ref, 'name', d ->> 'name', 'action', res ->> 'action', 'detail', res ->> 'detail');
    end loop;

    for r in select * from jsonb_array_elements(coalesce(p -> 'leads', '[]')) loop
      ref := r ->> 'external_ref';
      rid := coalesce(public.import_ref_id('leads', ref), public.import_phone_match('leads', r ->> 'phone'));
      d := (r - 'rep' - 'notes') || jsonb_build_object('assigned_rep_id', public.import_staff_id(r ->> 'rep'));
      pid := rid;
      res := public.import_upsert('leads', rid, d, p_overwrite);
      if r ->> 'notes' is not null and not exists (
        select 1 from public.lead_notes n where n.lead_id = (res ->> 'id')::uuid and regexp_replace(n.body, '\s+', ' ', 'g') = regexp_replace(r ->> 'notes', '\s+', ' ', 'g'))
        -- a downloaded workbook holds all of a lead's notes in one cell
        and regexp_replace(r ->> 'notes', '\s+', ' ', 'g') is distinct from (
          select regexp_replace(string_agg(n.body, ' ' order by n.created_at, n.id), '\s+', ' ', 'g') from public.lead_notes n where n.lead_id = (res ->> 'id')::uuid) then
        insert into public.lead_notes (lead_id, body, kind) values ((res ->> 'id')::uuid, r ->> 'notes', 'import');
        if pid is not null and res ->> 'action' = 'unchanged' then
          res := res || jsonb_build_object('action', 'changed', 'detail', 'note added');
        end if;
      end if;
      report := report || jsonb_build_object('tab', 'Leads', 'ref', ref, 'name', r ->> 'name', 'action', res ->> 'action', 'detail', res ->> 'detail');
    end loop;

    for r in select * from jsonb_array_elements(coalesce(p -> 'enrolments', '[]')) loop
      ref := r ->> 'external_ref';
      rid := public.import_ref_id('enrolments', ref);
      select s.id, s.client_id into sid, cid from public.students s
        where s.client_id = public.import_ref_id('clients', r ->> 'client_ref') order by s.external_ref limit 1;
      if rid is not null then select student_id into sid from public.enrolments where id = rid; end if;
      if sid is null then
        report := report || jsonb_build_object('tab', 'Enrolments', 'ref', ref, 'name', r ->> 'course', 'action', 'rejected', 'detail', 'No student found for client ID ' || coalesce(r ->> 'client_ref', '(empty)'));
        continue;
      end if;
      tid := public.import_ref_id('teachers', r ->> 'teacher_ref');
      if r ->> 'teacher_ref' is not null and tid is null then
        report := report || jsonb_build_object('tab', 'Enrolments', 'ref', ref, 'name', r ->> 'course', 'action', 'rejected', 'detail', 'Teacher ID ' || (r ->> 'teacher_ref') || ' was not found');
        continue;
      end if;
      d := (r - 'client_ref' - 'teacher_ref' - 'rep') || jsonb_build_object('student_id', sid, 'teacher_id', tid, 'rep_id', public.import_staff_id(r ->> 'rep'));
      res := public.import_upsert('enrolments', rid, d, p_overwrite);
      update public.students set teacher_id = coalesce(teacher_id, tid), course = coalesce(course, r ->> 'course') where id = sid and (teacher_id is null or course is null);
      report := report || jsonb_build_object('tab', 'Enrolments', 'ref', ref,
        'name', (select c.name from public.students s join public.clients c on c.id = s.client_id where s.id = sid) || coalesce(' · ' || (r ->> 'course'), ''),
        'action', res ->> 'action', 'detail', res ->> 'detail');
    end loop;

    -- student status follows their courses (only for students this import created or linked)
    update public.students s set status = v.st
    from (select e.student_id,
            case when bool_or(e.status = 'active') then 'active'
                 when bool_or(e.status = 'finished') then 'finished'
                 when bool_or(e.status = 'cancelled') then 'cancelled'
                 else 'paused' end as st
          from public.enrolments e
          where e.external_ref in (select z ->> 'external_ref' from jsonb_array_elements(coalesce(p -> 'enrolments', '[]')) z)
          group by e.student_id) v
    where s.id = v.student_id and s.status = 'active' and s.status <> v.st;

    -- money in: never changes a payment the CRM already has
    for r in select * from jsonb_array_elements(coalesce(p -> 'client_payments', '[]')) z order by z ->> 'paid_on', z ->> 'external_ref' loop
      ref := r ->> 'external_ref'; amt := (r ->> 'amount')::numeric;
      rid := public.import_ref_id('client_payments', ref);
      if rid is not null then
        select to_jsonb(cp) into x from public.client_payments cp where id = rid;
        if (x ->> 'amount')::numeric <> amt or x ->> 'paid_on' <> r ->> 'paid_on' then
          report := report || jsonb_build_object('tab', 'Client payments', 'ref', ref, 'name', r ->> 'payer_name', 'action', 'different', 'detail', format('CRM has %s on %s, workbook has %s on %s. Correct it on the payment page.', x ->> 'amount', x ->> 'paid_on', amt, r ->> 'paid_on'));
        else
          report := report || jsonb_build_object('tab', 'Client payments', 'ref', ref, 'name', r ->> 'payer_name', 'action', 'unchanged', 'detail', '');
        end if;
        continue;
      end if;
      if r ->> 'held' is not null then
        report := report || jsonb_build_object('tab', 'Client payments', 'ref', ref, 'name', r ->> 'payer_name', 'action', 'held', 'detail', r ->> 'held');
        continue;
      end if;
      select * into en from public.enrolments where external_ref = r ->> 'enrolment_ref';
      if en.id is null then
        report := report || jsonb_build_object('tab', 'Client payments', 'ref', ref, 'name', r ->> 'payer_name', 'action', 'rejected', 'detail', 'Enrolment ID ' || coalesce(r ->> 'enrolment_ref', '(empty)') || ' was not found');
        continue;
      end if;
      select cp.id into pid from public.client_payments cp
        where not cp.void and cp.external_ref ~ '-C[0-9]+$' and cp.amount = amt
          and (cp.bank_ref = r ->> 'bank_ref' or abs(cp.paid_on - (r ->> 'paid_on')::date) <= 3) limit 1;
      if pid is not null then
        report := report || jsonb_build_object('tab', 'Client payments', 'ref', ref, 'name', r ->> 'payer_name', 'action', 'held', 'detail', format('AED %s on %s looks like a payment already in the CRM', amt, r ->> 'paid_on'));
        continue;
      end if;
      -- share the course's teacher pay and agreed commission across its payments
      select sum((z ->> 'amount')::numeric), max((z ->> 'paid_on') || '|' || (z ->> 'external_ref')) into tot, last_ref
        from jsonb_array_elements(p -> 'client_payments') z where z ->> 'enrolment_ref' = r ->> 'enrolment_ref' and z ->> 'held' is null;
      select coalesce(sum(teacher_share), 0), coalesce(sum(commission), 0) into share, com
        from public.client_payments where enrolment_id = en.id and not void;
      if last_ref = (r ->> 'paid_on') || '|' || ref then
        share := greatest(0, coalesce(en.teacher_due, 0) - share); com := greatest(0, coalesce(en.commission_due, 0) - com);
      else
        share := round(coalesce(en.teacher_due, 0) * amt / tot, 2); com := round(coalesce(en.commission_due, 0) * amt / tot, 2);
      end if;
      share := least(share, amt);
      d := (r - 'enrolment_ref' - 'held') || jsonb_build_object('student_id', en.student_id, 'enrolment_id', en.id, 'rep_id', en.rep_id,
        'teacher_share', share,
        -- a new sale with teacher pay but no agreed commission uses today's setting
        'commission_fixed', case when en.commission_due is null and en.teacher_due is not null then null else com end,
        'duplicate_confirmed', true, 'overpay_confirmed', true);
      if en.teacher_due is null then
        -- commission stays on hold until the owner or an admin enters the teacher share
        d := (d - 'commission_fixed') || jsonb_build_object('teacher_share_pending', true);
      end if;
      res := public.import_upsert('client_payments', null, d, false);
      report := report || jsonb_build_object('tab', 'Client payments', 'ref', ref, 'name', r ->> 'payer_name', 'action', 'new', 'detail', '');
    end loop;

    -- money out: an existing payout only changes when the team identifies it
    for r in select * from jsonb_array_elements(coalesce(p -> 'payouts', '[]')) z order by z ->> 'paid_on', z ->> 'external_ref' loop
      ref := r ->> 'external_ref'; amt := (r ->> 'amount')::numeric; typ := r ->> 'type';
      eid := public.import_ref_id('enrolments', r ->> 'enrolment_ref');
      if r ->> 'enrolment_ref' is not null and eid is null then
        report := report || jsonb_build_object('tab', 'Payouts', 'ref', ref, 'name', r ->> 'payee', 'action', 'rejected', 'detail', 'Enrolment ID ' || (r ->> 'enrolment_ref') || ' was not found');
        continue;
      end if;
      tid := null; repid := null;
      if typ = 'teacher' then
        select t.id into tid from public.teachers t where lower(t.name) = lower(r ->> 'payee') or t.name_ar = r ->> 'payee' order by (t.status = 'active') desc limit 1;
        if tid is null and r ->> 'payee' is null then select teacher_id into tid from public.enrolments where id = eid; end if;
      elsif typ = 'commission' and r ->> 'payee' is not null then
        repid := public.import_staff_id(r ->> 'payee');
      end if;
      d := (r - 'enrolment_ref' - 'payee') || jsonb_build_object('enrolment_id', eid, 'teacher_id', tid, 'staff_id', repid,
        'payee', coalesce(r ->> 'payee', (select name from public.teachers where id = tid), 'To confirm'));
      rid := public.import_ref_id('payouts', ref);
      if rid is not null then
        select to_jsonb(o) into x from public.payouts o where id = rid;
        old_type := x ->> 'type';
        if (x ->> 'amount')::numeric <> amt or x ->> 'paid_on' <> r ->> 'paid_on' then
          report := report || jsonb_build_object('tab', 'Payouts', 'ref', ref, 'name', d ->> 'payee', 'action', 'different', 'detail', format('CRM has %s on %s, workbook has %s on %s. Correct it on the payout page.', x ->> 'amount', x ->> 'paid_on', amt, r ->> 'paid_on'));
          continue;
        end if;
        if d ->> 'payee' = 'To confirm' then d := d - 'payee'; end if;
        res := public.import_upsert('payouts', rid, d, p_overwrite or old_type = 'unconfirmed' or x ->> 'payee' = 'To confirm');
        report := report || jsonb_build_object('tab', 'Payouts', 'ref', ref, 'name', coalesce(d ->> 'payee', x ->> 'payee'), 'action', res ->> 'action', 'detail', res ->> 'detail');
        continue;
      end if;
      select o.id into pid from public.payouts o
        where not o.void and o.external_ref ~ '-C[0-9]+$' and o.amount = amt and abs(o.paid_on - (r ->> 'paid_on')::date) <= 3 limit 1;
      if pid is not null then
        report := report || jsonb_build_object('tab', 'Payouts', 'ref', ref, 'name', d ->> 'payee', 'action', 'held', 'detail', format('AED %s on %s looks like a payout already in the CRM', amt, r ->> 'paid_on'));
        continue;
      end if;
      res := public.import_upsert('payouts', null, d, false);
      report := report || jsonb_build_object('tab', 'Payouts', 'ref', ref, 'name', d ->> 'payee', 'action', 'new', 'detail', case when typ = 'unconfirmed' then 'Loaded as "To confirm"' else '' end);
    end loop;

    -- link each identified payout to the first payment of its course that still has that much due
    for ln in
      select o.id, o.enrolment_id, o.type, o.amount from public.payouts o
      where o.client_payment_id is null and o.enrolment_id is not null and not o.void and o.type in ('teacher', 'commission', 'refund')
        and o.external_ref in (select z ->> 'external_ref' from jsonb_array_elements(coalesce(p -> 'payouts', '[]')) z)
      order by o.paid_on, o.external_ref
    loop
      pid := null;
      select cp.id into pid from public.client_payments cp
      where cp.enrolment_id = ln.enrolment_id and not cp.void
        and case ln.type when 'teacher' then cp.teacher_share when 'commission' then cp.commission else cp.amount end
            - coalesce((select sum(o.amount) from public.payouts o where o.client_payment_id = cp.id and o.type = ln.type and not o.void), 0) >= ln.amount
      order by cp.paid_on, cp.external_ref limit 1;
      if pid is not null then update public.payouts set client_payment_id = pid where id = ln.id; end if;
    end loop;

    for r in select * from jsonb_array_elements(coalesce(p -> 'classes', '[]')) loop
      ref := r ->> 'external_ref'; eid := public.import_ref_id('enrolments', r ->> 'enrolment_ref');
      if eid is null then
        report := report || jsonb_build_object('tab', 'Classes', 'ref', ref, 'name', r ->> 'held_on', 'action', 'rejected', 'detail', 'Enrolment ID ' || coalesce(r ->> 'enrolment_ref', '(empty)') || ' was not found');
        continue;
      end if;
      d := (r - 'enrolment_ref' - 'payout_ref') || jsonb_build_object('enrolment_id', eid, 'payout_id', public.import_ref_id('payouts', r ->> 'payout_ref'));
      res := public.import_upsert('classes', public.import_ref_id('classes', ref), d, p_overwrite);
      report := report || jsonb_build_object('tab', 'Classes', 'ref', ref, 'name', r ->> 'held_on', 'action', res ->> 'action', 'detail', res ->> 'detail');
    end loop;

    for r in select * from jsonb_array_elements(coalesce(p -> 'questions', '[]')) loop
      ref := r ->> 'external_ref';
      res := public.import_upsert('record_questions', public.import_ref_id('record_questions', ref), r, p_overwrite);
      report := report || jsonb_build_object('tab', 'To confirm', 'ref', ref, 'name', left(r ->> 'question', 80), 'action', res ->> 'action', 'detail', res ->> 'detail');
    end loop;

    -- confirm against the bank where the reference is the same and the parts add
    -- up to the statement line exactly
    for ln in
      select b.id, b.ref, b.amount from public.bank_lines b
      where not b.ignored and not exists (select 1 from public.bank_matches m where m.bank_line_id = b.id and m.unmatched_at is null)
    loop
      if ln.amount > 0 and (select sum(amount) from public.client_payments where bank_ref = ln.ref and not void) = ln.amount then
        insert into public.bank_matches (bank_line_id, client_payment_id, matched_amount)
          select ln.id, cp.id, cp.amount from public.client_payments cp where cp.bank_ref = ln.ref and not cp.void
            and not exists (select 1 from public.bank_matches m where m.client_payment_id = cp.id and m.unmatched_at is null);
        report := report || jsonb_build_object('tab', 'Bank', 'ref', ln.ref, 'name', '', 'action', 'matched', 'detail', '');
      elsif ln.amount < 0 and (select sum(amount) from public.payouts where bank_ref = ln.ref and not void) = -ln.amount then
        insert into public.bank_matches (bank_line_id, payout_id, matched_amount)
          select ln.id, o.id, o.amount from public.payouts o where o.bank_ref = ln.ref and not o.void
            and not exists (select 1 from public.bank_matches m where m.payout_id = o.id and m.unmatched_at is null);
        report := report || jsonb_build_object('tab', 'Bank', 'ref', ln.ref, 'name', '', 'action', 'matched', 'detail', '');
      end if;
    end loop;

    perform set_config('seedrix.importing', 'off', true);
    if not p_commit then raise exception 'preview only' using errcode = 'SX001'; end if;
  exception when sqlstate 'SX001' then
    perform set_config('seedrix.importing', 'off', true);
  end;
  return report;
end;
$$;
revoke all on function public.import_master_workbook(jsonb, boolean, boolean) from public, anon;
grant execute on function public.import_master_workbook(jsonb, boolean, boolean) to authenticated;

notify pgrst, 'reload schema';
