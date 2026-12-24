-- 007: onboarding forms. Staff send a private link; the client or teacher fills it
-- in; the owner or an admin reviews it; accepting it creates the profile.
-- Apply AFTER 006. Additive and safe to run again.

create table if not exists public.onboarding_forms (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('client', 'teacher')),
  -- the secret part of the link; replaced to cancel an old link
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  recipient text not null check (length(trim(recipient)) > 0),
  phone text,
  email text,
  locale text not null default 'en' check (locale in ('en', 'ar')),
  rep_id uuid references public.staff (id),
  lead_id uuid references public.leads (id),
  status text not null default 'sent' check (status in ('sent', 'changes', 'submitted', 'accepted', 'rejected', 'cancelled')),
  expires_at timestamptz not null default now() + interval '14 days',
  data jsonb not null default '{}',
  terms_version text,
  submitted_at timestamptz,
  review_note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  client_id uuid references public.clients (id),
  teacher_id uuid references public.teachers (id),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists onboarding_forms_status_idx on public.onboarding_forms (status, submitted_at);

drop trigger if exists onboarding_forms_meta on public.onboarding_forms;
create trigger onboarding_forms_meta before insert or update on public.onboarding_forms
  for each row execute function public.set_row_meta();

-- The activity log records what happened, never the link or the answers
-- (children's details, IBAN).
create or replace function public.onboarding_audit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (actor, actor_role, action, table_name, row_id, before, after)
  values (auth.uid(), case when auth.uid() is null then 'form' else public.staff_role() end, lower(tg_op), tg_table_name, new.id::text,
    case when tg_op = 'UPDATE' then to_jsonb(old) - 'data' - 'token' end, to_jsonb(new) - 'data' - 'token');
  return null;
end;
$$;
drop trigger if exists onboarding_forms_audit on public.onboarding_forms;
create trigger onboarding_forms_audit after insert or update on public.onboarding_forms
  for each row execute function public.onboarding_audit();

-- Answers, decisions and links change only through the functions below.
alter table public.onboarding_forms enable row level security;
revoke all on public.onboarding_forms from public, anon, authenticated;
grant select on public.onboarding_forms to authenticated;
grant insert (kind, recipient, phone, email, locale, rep_id, lead_id) on public.onboarding_forms to authenticated;
grant select, insert, update on public.onboarding_forms to service_role;

drop policy if exists onboarding_forms_select on public.onboarding_forms;
create policy onboarding_forms_select on public.onboarding_forms for select to authenticated
  using (public.is_manager() or (public.is_staff() and kind = 'client' and rep_id = public.staff_id()));
drop policy if exists onboarding_forms_insert on public.onboarding_forms;
create policy onboarding_forms_insert on public.onboarding_forms for insert to authenticated
  with check (public.is_manager() or (public.is_staff() and kind = 'client' and rep_id = public.staff_id()
    and (lead_id is null or exists (select 1 from public.leads l where l.id = lead_id and l.assigned_rep_id = public.staff_id()))));

-- ---------------------------------------------------------------------------
-- Public side: called only by the website's server with the service role
-- ---------------------------------------------------------------------------
create or replace function public.onboarding_open(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('kind', f.kind, 'recipient', f.recipient, 'phone', f.phone, 'email', f.email, 'locale', f.locale,
    'state', case when f.status in ('sent', 'changes') and f.expires_at <= now() then 'expired' else f.status end,
    'review_note', case when f.status = 'changes' then f.review_note end,
    -- earlier answers come back only when changes were asked for, and never the IBAN
    'data', case when f.status = 'changes' and f.expires_at > now() then f.data - 'iban' else '{}'::jsonb end)
  from public.onboarding_forms f where f.token = p_token and length(p_token) = 64;
$$;

create or replace function public.onboarding_submit(p_token text, p_data jsonb, p_terms text)
returns boolean language plpgsql security definer set search_path = public as $$
declare done uuid;
begin
  update public.onboarding_forms f set
    data = case when f.data ? 'iban' and not (p_data ? 'iban') then p_data || jsonb_build_object('iban', f.data -> 'iban') else p_data end,
    status = 'submitted', submitted_at = now(), terms_version = p_terms
  where f.token = p_token and length(p_token) = 64 and f.status in ('sent', 'changes') and f.expires_at > now()
  returning f.id into done;
  return done is not null;
end;
$$;
revoke all on function public.onboarding_open(text) from public, anon, authenticated;
revoke all on function public.onboarding_submit(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.onboarding_open(text) to service_role;
grant execute on function public.onboarding_submit(text, jsonb, text) to service_role;

-- ---------------------------------------------------------------------------
-- Staff side
-- ---------------------------------------------------------------------------
-- 'renew': new link and 14 more days (the old link stops working). 'cancel': close the link.
create or replace function public.onboarding_link(p_form uuid, p_action text)
returns void language plpgsql security definer set search_path = public as $$
declare f public.onboarding_forms;
begin
  select * into f from public.onboarding_forms where id = p_form for update;
  if not found or not (public.is_manager() or (public.is_staff() and f.kind = 'client' and f.rep_id = public.staff_id())) then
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

-- Ask for changes (reopens the link) or reject (deletes the answers).
create or replace function public.onboarding_return(p_form uuid, p_reject boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_manager() then raise exception 'Only the owner or an admin can review forms'; end if;
  if length(trim(coalesce(p_note, ''))) = 0 then raise exception 'Write a short note first'; end if;
  update public.onboarding_forms set
    status = case when p_reject then 'rejected' else 'changes' end,
    data = case when p_reject then '{}'::jsonb else data end,
    expires_at = case when p_reject then expires_at else now() + interval '14 days' end,
    review_note = trim(p_note), reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_form and status = 'submitted';
  if not found then raise exception 'This form is not waiting for review'; end if;
end;
$$;

-- Accept: creates the profile, or fills in the one chosen in p_existing.
-- One transaction, once only. Returns the client or teacher id.
create or replace function public.onboarding_accept(p_form uuid, p_existing uuid default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  f public.onboarding_forms; d jsonb; s jsonb; pid uuid; days text;
begin
  if not public.is_manager() then raise exception 'Only the owner or an admin can accept forms'; end if;
  select * into f from public.onboarding_forms where id = p_form for update;
  if not found or f.status <> 'submitted' then raise exception 'This form is not waiting for review'; end if;
  d := f.data;

  if f.kind = 'client' then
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
      update public.clients set notes = concat_ws(E'\n', notes, 'From onboarding form: ' || trim(d ->> 'notes')) where id = pid;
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
      rate_note = coalesce(t.rate_note, 'Asked for: ' || (d ->> 'expected_rate')),
      notes = nullif(concat_ws(E'\n', t.notes, 'Qualifications: ' || (d ->> 'qualifications'), 'Experience: ' || (d ->> 'experience'),
        'Permit or licence: ' || (d ->> 'permit'), 'References: ' || (d ->> 'references')), '')
    where t.id = pid;
    update public.onboarding_forms set teacher_id = pid where id = p_form;
  end if;

  update public.onboarding_forms set status = 'accepted', reviewed_by = auth.uid(), reviewed_at = now(), review_note = nullif(trim(p_note), ''),
    data = data - 'iban' where id = p_form;
  return pid;
end;
$$;

revoke all on function public.onboarding_link(uuid, text) from public, anon;
revoke all on function public.onboarding_return(uuid, boolean, text) from public, anon;
revoke all on function public.onboarding_accept(uuid, uuid, text) from public, anon;
grant execute on function public.onboarding_link(uuid, text) to authenticated;
grant execute on function public.onboarding_return(uuid, boolean, text) to authenticated;
grant execute on function public.onboarding_accept(uuid, uuid, text) to authenticated;

notify pgrst, 'reload schema';
