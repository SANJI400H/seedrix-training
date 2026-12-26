-- 011: forms for students, consent records, private teacher documents and permit dates.
-- Apply AFTER 010. Additive and safe to run again. Never edit 001 to 007.

-- ---------------------------------------------------------------------------
-- Forms: a student form for an existing client, who filled it in, marketing
-- ---------------------------------------------------------------------------
alter table public.onboarding_forms add column if not exists for_client_id uuid references public.clients (id);
alter table public.onboarding_forms drop constraint if exists onboarding_forms_kind_check;
alter table public.onboarding_forms add constraint onboarding_forms_kind_check check (kind in ('client', 'teacher', 'student'));
alter table public.onboarding_forms drop constraint if exists onboarding_forms_client_check;
alter table public.onboarding_forms add constraint onboarding_forms_client_check check ((kind = 'student') = (for_client_id is not null));
grant insert (for_client_id) on public.onboarding_forms to authenticated;

alter table public.clients add column if not exists marketing_ok boolean not null default false;
alter table public.clients add column if not exists marketing_ok_at timestamptz;
alter table public.clients add column if not exists marketing_version text;

drop policy if exists onboarding_forms_select on public.onboarding_forms;
create policy onboarding_forms_select on public.onboarding_forms for select to authenticated
  using (public.is_manager() or (public.is_staff() and kind in ('client', 'student') and rep_id = public.staff_id()));
drop policy if exists onboarding_forms_insert on public.onboarding_forms;
create policy onboarding_forms_insert on public.onboarding_forms for insert to authenticated
  with check (public.is_manager() or (public.is_staff() and kind in ('client', 'student') and rep_id = public.staff_id()
    and (lead_id is null or exists (select 1 from public.leads l where l.id = lead_id and l.assigned_rep_id = public.staff_id()))
    and (for_client_id is null or exists (select 1 from public.clients c where c.id = for_client_id and c.rep_id = public.staff_id()))));

-- Anyone under 18 needs a parent or guardian: a learner may sign only for
-- themselves, with a date of birth that makes them an adult.
create or replace function public.onboarding_age_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare s jsonb; dob date; today date := (now() at time zone 'Asia/Dubai')::date;
begin
  if new.status <> 'submitted' or old.status = 'submitted' or new.kind = 'teacher' then return new; end if;
  if new.data ->> 'submitter_role' is not distinct from 'learner' then
    if jsonb_array_length(coalesce(new.data -> 'students', '[]')) <> 1 then raise exception 'An adult learner can sign only for themselves'; end if;
    s := new.data -> 'students' -> 0;
    dob := (s ->> 'date_of_birth')::date;
    if dob is null or dob > (today - interval '18 years')::date then raise exception 'A parent or guardian has to fill in this form'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists onboarding_forms_age on public.onboarding_forms;
create trigger onboarding_forms_age before update on public.onboarding_forms
  for each row execute function public.onboarding_age_guard();

create or replace function public.onboarding_link(p_form uuid, p_action text)
returns void language plpgsql security definer set search_path = public as $$
declare f public.onboarding_forms;
begin
  select * into f from public.onboarding_forms where id = p_form for update;
  if not found or not (public.is_manager() or (public.is_staff() and f.kind in ('client', 'student') and f.rep_id = public.staff_id())) then
    raise exception 'Form not found';
  end if;
  if f.status not in ('sent', 'changes', 'cancelled') then raise exception 'This form has already been submitted'; end if;
  if p_action = 'renew' then
    update public.onboarding_forms set token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
      expires_at = now() + interval '14 days', status = case when status = 'cancelled' then 'sent' else status end where id = p_form;
  elsif p_action = 'cancel' then
    update public.onboarding_forms set status = 'cancelled' where id = p_form;
  else
    raise exception 'Unknown action';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Teacher documents: files in a private bucket, a record here, every view logged
-- ---------------------------------------------------------------------------
create table if not exists public.teacher_documents (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid references public.teachers (id),
  form_id uuid references public.onboarding_forms (id),
  kind text not null check (kind in ('emirates_id', 'permit', 'good_conduct')),
  path text not null unique,
  mime text not null check (mime in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 4194304),
  created_at timestamptz not null default now(),
  -- empty when the teacher sent it through their own form
  created_by uuid,
  removed_at timestamptz,
  file_deleted_at timestamptz,
  check (teacher_id is not null or form_id is not null)
);
create index if not exists teacher_documents_teacher_idx on public.teacher_documents (teacher_id) where removed_at is null;
create index if not exists teacher_documents_form_idx on public.teacher_documents (form_id) where removed_at is null;

create table if not exists public.teacher_document_views (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.teacher_documents (id),
  viewed_by uuid not null,
  viewed_at timestamptz not null default now()
);
create index if not exists teacher_document_views_idx on public.teacher_document_views (document_id, viewed_at desc);

alter table public.teacher_documents enable row level security;
alter table public.teacher_document_views enable row level security;
revoke all on public.teacher_documents, public.teacher_document_views from public, anon, authenticated, service_role;
-- the file path is given out only by teacher_document_open(), which logs the view
grant select (id, teacher_id, form_id, kind, mime, size_bytes, created_at, created_by, removed_at) on public.teacher_documents to authenticated;
grant select on public.teacher_document_views to authenticated;
drop policy if exists teacher_documents_select on public.teacher_documents;
create policy teacher_documents_select on public.teacher_documents for select to authenticated using (public.is_manager());
drop policy if exists teacher_document_views_select on public.teacher_document_views;
create policy teacher_document_views_select on public.teacher_document_views for select to authenticated using (public.is_manager());

create or replace function public.teacher_document_audit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (actor, actor_role, action, table_name, row_id, before, after)
  values (auth.uid(), case when auth.uid() is null then 'form' else public.staff_role() end, lower(tg_op), tg_table_name, new.id::text,
    case when tg_op = 'UPDATE' then to_jsonb(old) - 'path' end, to_jsonb(new) - 'path');
  return null;
end;
$$;
drop trigger if exists teacher_documents_audit on public.teacher_documents;
create trigger teacher_documents_audit after insert or update on public.teacher_documents
  for each row execute function public.teacher_document_audit();

-- Staff add a file (already uploaded by the server). It replaces the old one of its kind.
create or replace function public.teacher_document_add(p_teacher uuid, p_kind text, p_path text, p_mime text, p_size integer)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not public.is_manager() then raise exception 'Only the owner or an admin can add documents'; end if;
  perform 1 from public.teachers where id = p_teacher for update;
  if not found then raise exception 'That teacher was not found'; end if;
  update public.teacher_documents set removed_at = now() where teacher_id = p_teacher and kind = p_kind and removed_at is null;
  insert into public.teacher_documents (teacher_id, kind, path, mime, size_bytes, created_by) values (p_teacher, p_kind, p_path, p_mime, p_size, auth.uid()) returning id into v;
  return v;
end;
$$;

create or replace function public.teacher_document_remove(p_document uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'Only the owner or an admin can remove documents'; end if;
  update public.teacher_documents set removed_at = now() where id = p_document and removed_at is null;
  if not found then raise exception 'That document was not found'; end if;
end;
$$;

-- The only way to a file: logs who opened it, then gives the path to the server.
create or replace function public.teacher_document_open(p_document uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if not public.is_manager() then raise exception 'Only the owner or an admin can open documents'; end if;
  select path into v from public.teacher_documents where id = p_document and removed_at is null;
  if v is null then raise exception 'That document was not found'; end if;
  insert into public.teacher_document_views (document_id, viewed_by) values (p_document, auth.uid());
  return v;
end;
$$;

-- The teacher's own form, called by the website's server.
create or replace function public.onboarding_document_add(p_token text, p_kind text, p_path text, p_mime text, p_size integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare f uuid;
begin
  select id into f from public.onboarding_forms where token = p_token and length(p_token) = 64 and kind = 'teacher'
    and status in ('sent', 'changes') and expires_at > now() for update;
  if f is null then return false; end if;
  update public.teacher_documents set removed_at = now() where form_id = f and kind = p_kind and removed_at is null;
  insert into public.teacher_documents (form_id, kind, path, mime, size_bytes) values (f, p_kind, p_path, p_mime, p_size);
  return true;
end;
$$;

create or replace function public.onboarding_documents(p_token text)
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(d.kind order by d.kind), '{}') from public.teacher_documents d join public.onboarding_forms f on f.id = d.form_id
  where f.token = p_token and length(p_token) = 64 and d.removed_at is null;
$$;

-- Files that must be deleted from storage: replaced, removed, or sent with a
-- form that was rejected, cancelled or left unfinished for 30 days.
create or replace function public.teacher_documents_purge(p_deleted text[] default '{}')
returns setof text language plpgsql security definer set search_path = public as $$
begin
  update public.teacher_documents set file_deleted_at = now() where path = any (p_deleted) and removed_at is not null and file_deleted_at is null;
  update public.teacher_documents d set removed_at = now() from public.onboarding_forms f
  where f.id = d.form_id and d.teacher_id is null and d.removed_at is null
    and (f.status in ('rejected', 'cancelled') or (f.status in ('sent', 'changes') and f.expires_at < now() - interval '30 days'));
  return query select path from public.teacher_documents where removed_at is not null and file_deleted_at is null order by removed_at limit 100;
end;
$$;

do $$ begin
  if exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'buckets') then
    insert into storage.buckets (id, name, public) values ('teacher-documents', 'teacher-documents', false)
    on conflict (id) do update set public = false;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Permit dates
-- ---------------------------------------------------------------------------
alter table public.teachers add column if not exists permit_expires_on date;

-- a request to the owner keeps the permit date too
create or replace function public.approval_fields(p_table text)
returns text[] language sql immutable as $$
  select case p_table
    when 'payouts' then array['paid_on', 'type', 'payee', 'teacher_id', 'staff_id', 'amount', 'client_payment_id', 'method', 'note', 'enrolment_id', 'sent_through', 'bank_ref', 'confirmed_by', 'proof', 'overpay_confirmed', 'void']
    when 'enrolments' then array['student_id', 'teacher_id', 'rep_id', 'course', 'delivery_mode', 'start_date', 'classes', 'class_type', 'package_code', 'agreed_fee', 'teacher_due', 'commission_due', 'status', 'next_payment_date', 'schedule', 'notes']
    when 'teachers' then array['name', 'nationality', 'languages', 'subjects', 'curricula', 'grade_range', 'emirate', 'areas', 'delivery_modes', 'availability', 'bio', 'status', 'phone', 'email', 'rate_aed', 'pay_unit', 'rate_note', 'bank_name', 'iban', 'permit_expires_on', 'rating', 'notes']
    when 'classes' then array['teacher_id', 'classes', 'paid_on', 'amount', 'note', 'bank_ref'] end;
$$;

create or replace function public.teacher_match_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare t public.teachers;
begin
  if new.teacher_id is null or coalesce(current_setting('seedrix.importing', true), '') = 'on' then return new; end if;
  if tg_op = 'UPDATE' and new.teacher_id is not distinct from old.teacher_id then return new; end if;
  select * into t from public.teachers where id = new.teacher_id;
  if t.status <> 'active' then raise exception '% is not an approved, active teacher yet.', t.name; end if;
  if t.permit_expires_on < (now() at time zone 'Asia/Dubai')::date then
    raise exception 'The permit of % has expired. Add the new permit date before a new match.', t.name;
  end if;
  return new;
end;
$$;

-- One row for each alert that was emailed, so the owner gets each one once.
create table if not exists public.permit_alerts (
  teacher_id uuid not null references public.teachers (id),
  expires_on date not null,
  days integer not null check (days in (60, 30, 7, 0)),
  created_at timestamptz not null default now(),
  primary key (teacher_id, expires_on, days)
);
alter table public.permit_alerts enable row level security;
revoke all on public.permit_alerts from public, anon, authenticated, service_role;

-- Gives each due alert to one caller, once. A teacher who is already inside a
-- shorter window gets only that alert.
create or replace function public.permit_alerts_due()
returns table (teacher text, expires_on date, days_left integer) language plpgsql security definer set search_path = public as $$
begin
  return query
  with due as (
    select t.id, t.name, t.permit_expires_on e, t.permit_expires_on - (now() at time zone 'Asia/Dubai')::date n
    from public.teachers t where t.status <> 'inactive' and t.permit_expires_on is not null
  ), put as (
    insert into public.permit_alerts as a (teacher_id, expires_on, days)
    select id, e, case when n < 0 then 0 when n <= 7 then 7 when n <= 30 then 30 else 60 end from due where n <= 60
    on conflict do nothing returning a.teacher_id
  )
  select d.name, d.e, d.n from due d join put p on p.teacher_id = d.id order by d.e;
end;
$$;

-- ---------------------------------------------------------------------------
-- Accepting a form: as in 007, plus student forms, marketing and documents
-- ---------------------------------------------------------------------------
create or replace function public.onboarding_accept(p_form uuid, p_existing uuid default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  f public.onboarding_forms; d jsonb; s jsonb; pid uuid; days text;
begin
  if not public.is_manager() then raise exception 'Only the owner or an admin can accept forms'; end if;
  select * into f from public.onboarding_forms where id = p_form for update;
  if not found or f.status <> 'submitted' then raise exception 'This form is not waiting for review'; end if;
  d := f.data;

  if f.kind in ('client', 'student') then
   if f.kind = 'student' then
    -- a student form adds to one known client and leaves that client's own details alone
    select id into pid from public.clients where id = f.for_client_id for update;
    if pid is null then raise exception 'That client was not found'; end if;
   else
    if p_existing is null then
      insert into public.clients (name, phone, rep_id, lead_id) values (d ->> 'name', d ->> 'phone', f.rep_id, f.lead_id) returning id into pid;
    else
      select id into pid from public.clients where id = p_existing for update;
      if pid is null then raise exception 'That client was not found'; end if;
    end if;
    update public.clients c set
      name = d ->> 'name', phone = d ->> 'phone',
      whatsapp = coalesce(d ->> 'whatsapp', c.whatsapp), email = coalesce(d ->> 'email', c.email),
      emirate = coalesce(d ->> 'emirate', c.emirate), area = coalesce(d ->> 'area', c.area), address = coalesce(d ->> 'address', c.address),
      preferred_language = coalesce(d ->> 'preferred_language', c.preferred_language), payer_names = coalesce(d ->> 'payer_names', c.payer_names),
      source = coalesce(c.source, (select l.source from public.leads l where l.id = f.lead_id)),
      lead_id = coalesce(c.lead_id, f.lead_id), rep_id = coalesce(c.rep_id, f.rep_id),
      onboarding_done = true, terms_accepted = true, payment_link_only = true,
      terms_accepted_on = (f.submitted_at at time zone 'Asia/Dubai')::date
    where c.id = pid;
   end if;
    if (d ->> 'marketing_ok')::boolean is true then
      update public.clients set marketing_ok = true, marketing_ok_at = f.submitted_at, marketing_version = f.terms_version where id = pid;
    elsif d ? 'marketing_ok' and f.kind = 'client' then
      update public.clients set marketing_ok = false, marketing_ok_at = f.submitted_at, marketing_version = f.terms_version where id = pid;
    end if;
    for s in select * from jsonb_array_elements(coalesce(d -> 'students', '[]')) loop
      -- a child this client already has is filled in, not added again; so is an
      -- imported record that was still waiting for the student's name
      update public.students x set
        name = trim(s ->> 'name'),
        grade = coalesce(s ->> 'grade', x.grade), school = coalesce(s ->> 'school', x.school), curriculum = coalesce(s ->> 'curriculum', x.curriculum),
        subjects = coalesce(s ->> 'subjects', x.subjects), goal = coalesce(s ->> 'goal', x.goal), delivery_mode = coalesce(s ->> 'delivery_mode', x.delivery_mode),
        schedule = coalesce(s ->> 'schedule', x.schedule), learning_needs = coalesce(s ->> 'learning_needs', x.learning_needs),
        date_of_birth = coalesce((s ->> 'date_of_birth')::date, x.date_of_birth), emergency_contact = coalesce(d ->> 'emergency_contact', x.emergency_contact), consent_signed = true
      where x.id = (select y.id from public.students y where y.client_id = pid
        and (lower(trim(y.name)) = lower(trim(s ->> 'name')) or y.name like '%(student name needed)')
        order by lower(trim(y.name)) = lower(trim(s ->> 'name')) desc, y.external_ref limit 1);
      if not found then
        insert into public.students (client_id, name, phone, payer_name, rep_id, lead_id, grade, school, curriculum, subjects, goal, delivery_mode,
          schedule, learning_needs, date_of_birth, emergency_contact, consent_signed)
        select pid, trim(s ->> 'name'), c.phone, c.payer_names, c.rep_id, c.lead_id, s ->> 'grade', s ->> 'school', s ->> 'curriculum', s ->> 'subjects', s ->> 'goal',
          s ->> 'delivery_mode', s ->> 'schedule', s ->> 'learning_needs', (s ->> 'date_of_birth')::date, d ->> 'emergency_contact', true
        from public.clients c where c.id = pid;
      end if;
    end loop;
    if nullif(trim(d ->> 'notes'), '') is not null then
      update public.clients set notes = concat_ws(E'\n', notes, 'From ' || f.kind || ' form: ' || trim(d ->> 'notes')) where id = pid;
    end if;
    update public.leads set stage = 'enrolled' where id = f.lead_id and stage <> 'enrolled';
    update public.onboarding_forms set client_id = pid where id = p_form;
  else
    if p_existing is null then
      insert into public.teachers (name, status) values (d ->> 'name', 'onboarding') returning id into pid;
    else
      select id into pid from public.teachers where id = p_existing for update;
      if pid is null then raise exception 'That teacher was not found'; end if;
    end if;
    update public.teachers t set
      name = d ->> 'name', phone = d ->> 'phone', email = coalesce(d ->> 'email', t.email), nationality = coalesce(d ->> 'nationality', t.nationality),
      languages = coalesce(d ->> 'languages', t.languages), subjects = coalesce(d ->> 'subjects', t.subjects), curricula = coalesce(d ->> 'curricula', t.curricula),
      grade_range = coalesce(d ->> 'grade_range', t.grade_range), emirate = coalesce(d ->> 'emirate', t.emirate), areas = coalesce(d ->> 'areas', t.areas),
      delivery_modes = coalesce(d ->> 'delivery_modes', t.delivery_modes), availability = coalesce(d ->> 'availability', t.availability),
      bio = coalesce(d ->> 'bio', t.bio), bank_name = coalesce(d ->> 'bank_name', t.bank_name), iban = coalesce(d ->> 'iban', t.iban),
      bank_details_saved = t.bank_details_saved or d ? 'iban', form_received = true,
      permit_expires_on = coalesce((d ->> 'permit_expires_on')::date, t.permit_expires_on),
      rate_note = coalesce(t.rate_note, 'Asked for: ' || (d ->> 'expected_rate')),
      notes = nullif(concat_ws(E'\n', t.notes, 'Qualifications: ' || (d ->> 'qualifications'), 'Experience: ' || (d ->> 'experience'),
        'Permit or licence: ' || (d ->> 'permit'), 'References: ' || (d ->> 'references')), '')
    where t.id = pid;
    update public.onboarding_forms set teacher_id = pid where id = p_form;
    update public.teacher_documents x set removed_at = now() where x.teacher_id = pid and x.removed_at is null
      and exists (select 1 from public.teacher_documents n where n.form_id = p_form and n.removed_at is null and n.kind = x.kind);
    update public.teacher_documents set teacher_id = pid where form_id = p_form and removed_at is null;
  end if;

  update public.onboarding_forms set status = 'accepted', reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(trim(p_note), ''),
    data = data - 'iban' where id = p_form;
  return pid;
end;
$$;


revoke all on function public.teacher_document_add(uuid, text, text, text, integer) from public, anon;
revoke all on function public.teacher_document_remove(uuid) from public, anon;
revoke all on function public.teacher_document_open(uuid) from public, anon;
revoke all on function public.onboarding_document_add(text, text, text, text, integer) from public, anon, authenticated;
revoke all on function public.onboarding_documents(text) from public, anon, authenticated;
revoke all on function public.teacher_documents_purge(text[]) from public, anon, authenticated;
revoke all on function public.permit_alerts_due() from public, anon, authenticated;
grant execute on function public.teacher_document_add(uuid, text, text, text, integer) to authenticated;
grant execute on function public.teacher_document_remove(uuid) to authenticated;
grant execute on function public.teacher_document_open(uuid) to authenticated;
grant execute on function public.onboarding_document_add(text, text, text, text, integer) to service_role;
grant execute on function public.onboarding_documents(text) to service_role;
grant execute on function public.teacher_documents_purge(text[]) to service_role;
grant execute on function public.permit_alerts_due() to service_role;

notify pgrst, 'reload schema';
