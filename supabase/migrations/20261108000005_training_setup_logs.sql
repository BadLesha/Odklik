-- =====================================================================
-- Training, AI setup proposals, hygiene logs
-- =====================================================================

-- ---------------------------------------------------------------------
-- Training
-- ---------------------------------------------------------------------
create table public.training_modules (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 150),
  description text not null default '' check (char_length(description) <= 2000),
  position_id uuid,
  sort int not null default 0,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (location_id, id),
  foreign key (location_id, position_id) references public.positions (location_id, id) on delete set null (position_id)
);

create table public.training_steps (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  module_id uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 150),
  body text not null default '' check (char_length(body) <= 5000),
  image_path text,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  foreign key (location_id, module_id) references public.training_modules (location_id, id) on delete cascade,
  check (image_path is null or split_part(image_path, '/', 1) = location_id::text)
);
create index training_steps_module_idx on public.training_steps (module_id, sort);

create table public.training_progress (
  step_id uuid not null references public.training_steps (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key (step_id, user_id)
);

create function public.trg_progress_location()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  select location_id into new.location_id from public.training_steps where id = new.step_id;
  if new.location_id is null then perform public.app_error('not_found'); end if;
  return new;
end;
$$;
create trigger training_progress_loc before insert on public.training_progress
  for each row execute function public.trg_progress_location();

alter table public.training_modules enable row level security;
alter table public.training_steps enable row level security;
alter table public.training_progress enable row level security;

create policy tm_select on public.training_modules for select to authenticated using (public.is_member(location_id));
create policy tm_write on public.training_modules for all to authenticated
  using (public.is_manager(location_id)) with check (public.is_manager(location_id));
create policy ts_select on public.training_steps for select to authenticated using (public.is_member(location_id));
create policy ts_write on public.training_steps for all to authenticated
  using (public.is_manager(location_id)) with check (public.is_manager(location_id));

-- Own progress; managers and the assigned mentor can see everyone's progress.
create policy tp_select on public.training_progress for select to authenticated
  using (user_id = auth.uid() or public.is_manager(location_id)
         or exists (select 1 from public.memberships m
                    where m.location_id = training_progress.location_id and m.user_id = training_progress.user_id
                      and m.mentor_id = auth.uid()));
create policy tp_insert on public.training_progress for insert to authenticated
  with check (user_id = auth.uid());
create policy tp_delete on public.training_progress for delete to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- Setup proposals (AI or built-in templates) – never applied automatically
-- ---------------------------------------------------------------------
create table public.setup_proposals (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  source text not null check (source in ('ai', 'template')),
  input text not null default '' check (char_length(input) <= 4000),
  payload jsonb not null,
  status text not null default 'draft' check (status in ('draft', 'applied', 'discarded')),
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  applied_at timestamptz
);

alter table public.setup_proposals enable row level security;
create policy sp_select on public.setup_proposals for select to authenticated
  using (public.has_role(location_id, array['owner']::public.member_role[]));
create policy sp_insert on public.setup_proposals for insert to authenticated
  with check (public.has_role(location_id, array['owner']::public.member_role[]) and status = 'draft');

-- Apply the (edited) proposal in one transaction.
create function public.apply_setup_proposal(p_proposal uuid, p_payload jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  sp public.setup_proposals;
  pos jsonb; cl jsonb; item jsonb; tr jsonb; st jsonb; lf jsonb;
  pos_map jsonb := '{}'::jsonb;
  pid uuid; cid uuid; mid uuid;
  n_pos int := 0; n_cl int := 0; n_tpl int := 0; n_tr int := 0; n_log int := 0;
  i int;
begin
  select * into sp from public.setup_proposals where id = p_proposal for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_owner(sp.location_id);
  if sp.status = 'applied' then perform public.app_error('proposal_already_applied'); end if;
  if jsonb_typeof(p_payload) <> 'object' then perform public.app_error('invalid_payload'); end if;

  -- positions (reuse existing by name)
  for pos in select * from jsonb_array_elements(coalesce(p_payload -> 'positions', '[]')) loop
    select id into pid from public.positions where location_id = sp.location_id and name = trim(pos ->> 'name');
    if pid is null then
      insert into public.positions (location_id, name, description)
      values (sp.location_id, trim(pos ->> 'name'), left(coalesce(pos ->> 'description', ''), 500))
      returning id into pid;
      n_pos := n_pos + 1;
    end if;
    pos_map := pos_map || jsonb_build_object(trim(pos ->> 'name'), pid);
    pid := null;
  end loop;

  -- checklists + their items as daily templates
  i := 0;
  for cl in select * from jsonb_array_elements(coalesce(p_payload -> 'checklists', '[]')) loop
    i := i + 1;
    insert into public.checklists (location_id, name, day_part, sort)
    values (sp.location_id, trim(cl ->> 'name'), (cl ->> 'day_part')::public.day_part, i)
    returning id into cid;
    n_cl := n_cl + 1;
    for item in select * from jsonb_array_elements(coalesce(cl -> 'items', '[]')) loop
      insert into public.task_templates (location_id, checklist_id, title, description, recurrence, weekdays,
        due_time, assign_position_id, priority, requires_photo, requires_approval, sort, created_by)
      values (sp.location_id, cid, trim(item ->> 'title'), left(coalesce(item ->> 'description', ''), 2000),
        'daily', '{1,2,3,4,5,6,7}', nullif(item ->> 'due_time', '')::time,
        (pos_map ->> (item ->> 'position'))::uuid,
        coalesce(item ->> 'priority', 'normal')::public.task_priority,
        coalesce((item ->> 'requires_photo')::boolean, false),
        coalesce((item ->> 'requires_approval')::boolean, false),
        n_tpl, auth.uid());
      n_tpl := n_tpl + 1;
    end loop;
  end loop;

  -- standalone recurring tasks
  for item in select * from jsonb_array_elements(coalesce(p_payload -> 'recurring_tasks', '[]')) loop
    insert into public.task_templates (location_id, title, description, recurrence, weekdays, due_time,
      assign_position_id, priority, requires_photo, requires_approval, sort, created_by)
    values (sp.location_id, trim(item ->> 'title'), left(coalesce(item ->> 'description', ''), 2000),
      coalesce(item ->> 'recurrence', 'daily'),
      coalesce((select array_agg(x::smallint) from jsonb_array_elements_text(item -> 'weekdays') x), '{1,2,3,4,5,6,7}'),
      nullif(item ->> 'due_time', '')::time,
      (pos_map ->> (item ->> 'position'))::uuid,
      coalesce(item ->> 'priority', 'normal')::public.task_priority,
      coalesce((item ->> 'requires_photo')::boolean, false),
      coalesce((item ->> 'requires_approval')::boolean, false),
      n_tpl, auth.uid());
    n_tpl := n_tpl + 1;
  end loop;

  -- training modules
  i := 0;
  for tr in select * from jsonb_array_elements(coalesce(p_payload -> 'trainings', '[]')) loop
    i := i + 1;
    insert into public.training_modules (location_id, title, description, position_id, sort)
    values (sp.location_id, trim(tr ->> 'title'), left(coalesce(tr ->> 'description', ''), 2000),
            (pos_map ->> (tr ->> 'position'))::uuid, i)
    returning id into mid;
    n_tr := n_tr + 1;
    for st in select * from jsonb_array_elements(coalesce(tr -> 'steps', '[]')) loop
      insert into public.training_steps (location_id, module_id, title, body, sort)
      values (sp.location_id, mid, trim(st ->> 'title'), left(coalesce(st ->> 'body', ''), 5000),
              (select count(*) from public.training_steps where module_id = mid));
    end loop;
  end loop;

  -- hygiene log forms: only those the owner explicitly kept; always marked as unverified draft
  for lf in select * from jsonb_array_elements(coalesce(p_payload -> 'log_forms', '[]')) loop
    insert into public.log_forms (location_id, name, description, fields, verified)
    values (sp.location_id, trim(lf ->> 'name'), left(coalesce(lf ->> 'description', ''), 1000),
            coalesce(lf -> 'fields', '[]'), false);
    n_log := n_log + 1;
  end loop;

  update public.setup_proposals set status = 'applied', applied_at = now(), payload = p_payload where id = sp.id;
  perform public.generate_tasks_for(sp.location_id, public.location_today(sp.location_id));
  perform public.audit(sp.location_id, 'setup.applied', 'setup_proposal', sp.id,
    jsonb_build_object('source', sp.source, 'positions', n_pos, 'checklists', n_cl, 'templates', n_tpl,
                       'trainings', n_tr, 'log_forms', n_log));
  return jsonb_build_object('positions', n_pos, 'checklists', n_cl, 'templates', n_tpl, 'trainings', n_tr, 'log_forms', n_log);
end;
$$;

-- ---------------------------------------------------------------------
-- Hygiene / digital logs
-- ---------------------------------------------------------------------
create table public.log_forms (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  -- [{ key, label, type: number|text|boolean, unit?, min?, max?, required }]
  fields jsonb not null default '[]'::jsonb check (jsonb_typeof(fields) = 'array' and jsonb_array_length(fields) <= 20),
  verified boolean not null default false, -- owner/responsible person confirmed the form & limits
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (location_id, id)
);

create table public.log_entries (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  form_id uuid not null,
  recorded_by uuid references public.profiles (id) on delete set null,
  recorded_at timestamptz not null default now(),
  values jsonb not null,
  comment text not null default '' check (char_length(comment) <= 1000),
  out_of_range boolean not null default false,
  client_request_id uuid,
  created_at timestamptz not null default now(),
  unique (recorded_by, client_request_id),
  foreign key (location_id, form_id) references public.log_forms (location_id, id) on delete cascade
);
create index log_entries_form_idx on public.log_entries (form_id, recorded_at desc);

alter table public.log_forms enable row level security;
alter table public.log_entries enable row level security;

create policy lf_select on public.log_forms for select to authenticated using (public.is_member(location_id));
create policy lf_write on public.log_forms for all to authenticated
  using (public.is_manager(location_id)) with check (public.is_manager(location_id));
-- `verified` may only be set by owners
create function public.trg_log_form_verify()
returns trigger
language plpgsql
as $$
begin
  if new.verified and (tg_op = 'INSERT' or not old.verified)
     and not public.has_role(new.location_id, array['owner']::public.member_role[])
     and auth.uid() is not null then
    perform public.app_error('forbidden');
  end if;
  return new;
end;
$$;
create trigger log_forms_verify before insert or update on public.log_forms
  for each row execute function public.trg_log_form_verify();

create policy le_select on public.log_entries for select to authenticated using (public.is_member(location_id));
-- entries are immutable (insert through RPC only)

create function public.add_log_entry(p_form uuid, p_values jsonb, p_comment text default '',
                                     p_recorded_at timestamptz default null, p_client_request_id uuid default null)
returns public.log_entries
language plpgsql security definer
set search_path = public
as $$
declare
  f public.log_forms;
  e public.log_entries;
  fld jsonb; v jsonb; num numeric;
  clean jsonb := '{}'::jsonb;
  oor boolean := false;
  uid uuid := public.require_auth();
begin
  select * into f from public.log_forms where id = p_form;
  if not found or not f.active then perform public.app_error('not_found'); end if;
  perform public.require_member(f.location_id);
  if p_client_request_id is not null then
    select * into e from public.log_entries where recorded_by = uid and client_request_id = p_client_request_id;
    if found then return e; end if;
  end if;
  if p_recorded_at is not null and (p_recorded_at > now() + interval '5 minutes' or p_recorded_at < now() - interval '7 days') then
    perform public.app_error('invalid_time');
  end if;
  for fld in select * from jsonb_array_elements(f.fields) loop
    v := p_values -> (fld ->> 'key');
    if v is null or v = 'null'::jsonb or (jsonb_typeof(v) = 'string' and trim(v #>> '{}') = '') then
      if coalesce((fld ->> 'required')::boolean, false) then perform public.app_error('field_required:' || (fld ->> 'key')); end if;
      continue;
    end if;
    case fld ->> 'type'
      when 'number' then
        begin
          num := (v #>> '{}')::numeric;
        exception when others then
          perform public.app_error('field_invalid:' || (fld ->> 'key'));
        end;
        if (fld ? 'min' and fld ->> 'min' is not null and num < (fld ->> 'min')::numeric)
           or (fld ? 'max' and fld ->> 'max' is not null and num > (fld ->> 'max')::numeric) then
          oor := true;
        end if;
        clean := clean || jsonb_build_object(fld ->> 'key', num);
      when 'boolean' then
        if jsonb_typeof(v) <> 'boolean' then perform public.app_error('field_invalid:' || (fld ->> 'key')); end if;
        clean := clean || jsonb_build_object(fld ->> 'key', v);
      else
        clean := clean || jsonb_build_object(fld ->> 'key', left(v #>> '{}', 500));
    end case;
  end loop;
  insert into public.log_entries (location_id, form_id, recorded_by, recorded_at, values, comment, out_of_range, client_request_id)
  values (f.location_id, f.id, uid, coalesce(p_recorded_at, now()), clean, left(coalesce(p_comment, ''), 1000), oor, p_client_request_id)
  returning * into e;
  if oor then
    perform public.notify_roles(f.location_id, array['owner', 'manager']::public.member_role[], 'log_out_of_range',
      'Záznam mimo limitu: ' || f.name, left(coalesce(p_comment, ''), 200), '/zaznamy?form=' || f.id, e.id, 'log_oor:' || e.id);
  end if;
  return e;
end;
$$;
