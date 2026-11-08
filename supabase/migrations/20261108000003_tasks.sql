-- =====================================================================
-- Tasks: checklists, recurring templates, daily instances, history
-- =====================================================================

create type public.task_priority as enum ('low', 'normal', 'high');
create type public.day_part as enum ('opening', 'during', 'closing', 'anytime');
create type public.task_status as enum ('pending', 'in_progress', 'awaiting_approval', 'done');

create table public.checklists (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 100),
  day_part public.day_part not null default 'anytime',
  sort int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (location_id, id)
);

create table public.task_templates (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  checklist_id uuid,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  recurrence text not null default 'daily' check (recurrence in ('daily', 'weekly')),
  weekdays smallint[] not null default '{1,2,3,4,5,6,7}'
    check (cardinality(weekdays) between 1 and 7 and weekdays <@ '{1,2,3,4,5,6,7}'::smallint[]),
  due_time time,
  assign_user_id uuid references public.profiles (id) on delete set null,
  assign_position_id uuid,
  assign_role public.member_role,
  priority public.task_priority not null default 'normal',
  requires_photo boolean not null default false,
  requires_approval boolean not null default false,
  active boolean not null default true,
  sort int not null default 0,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (location_id, checklist_id) references public.checklists (location_id, id) on delete set null (checklist_id),
  foreign key (location_id, assign_position_id) references public.positions (location_id, id) on delete set null (assign_position_id)
);
create index task_templates_loc_idx on public.task_templates (location_id) where active;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  template_id uuid references public.task_templates (id) on delete set null,
  checklist_id uuid,
  task_date date not null,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 2000),
  due_at timestamptz,
  assign_user_id uuid references public.profiles (id) on delete set null,
  assign_position_id uuid,
  assign_role public.member_role,
  priority public.task_priority not null default 'normal',
  requires_photo boolean not null default false,
  requires_approval boolean not null default false,
  status public.task_status not null default 'pending',
  started_by uuid references public.profiles (id) on delete set null,
  started_at timestamptz,
  completed_by uuid references public.profiles (id) on delete set null,
  completed_at timestamptz,
  completion_note text check (char_length(completion_note) <= 1000),
  photo_path text,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  rejection_note text check (char_length(rejection_note) <= 1000),
  created_by uuid references public.profiles (id) on delete set null,
  client_request_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version int not null default 1,
  unique (template_id, task_date),
  unique (created_by, client_request_id),
  unique (location_id, id),
  foreign key (location_id, checklist_id) references public.checklists (location_id, id) on delete set null (checklist_id),
  foreign key (location_id, assign_position_id) references public.positions (location_id, id) on delete set null (assign_position_id)
);
create index tasks_loc_date_idx on public.tasks (location_id, task_date);
create index tasks_due_idx on public.tasks (due_at) where status <> 'done';

create table public.task_events (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.tasks (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  type text not null,
  note text,
  created_at timestamptz not null default now()
);
create index task_events_task_idx on public.task_events (task_id, created_at);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  client_request_id uuid,
  created_at timestamptz not null default now(),
  unique (author_id, client_request_id)
);
create index task_comments_task_idx on public.task_comments (task_id, created_at);

-- ---------------------------------------------------------------------
-- Integrity: assigned user must be a member of the same location
-- ---------------------------------------------------------------------
create function public.trg_check_assignee()
returns trigger
language plpgsql
as $$
begin
  perform public.assert_member_of(new.location_id, new.assign_user_id);
  return new;
end;
$$;

create trigger task_templates_assignee before insert or update of assign_user_id on public.task_templates
  for each row execute function public.trg_check_assignee();
create trigger tasks_assignee before insert or update of assign_user_id on public.tasks
  for each row execute function public.trg_check_assignee();

create function public.trg_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if tg_table_name = 'tasks' then new.version := old.version + 1; end if;
  return new;
end;
$$;
create trigger tasks_touch before update on public.tasks for each row execute function public.trg_touch();
create trigger task_templates_touch before update on public.task_templates for each row execute function public.trg_touch();

-- ---------------------------------------------------------------------
-- Who is responsible for a task (resolves user / position / role / everyone)
-- ---------------------------------------------------------------------
create function public.task_assignees(t public.tasks)
returns setof uuid
language sql stable security definer
set search_path = public
as $$
  select m.user_id from public.memberships m
  where m.location_id = t.location_id and m.active
    and (
      (t.assign_user_id is not null and m.user_id = t.assign_user_id)
      or (t.assign_user_id is null and t.assign_position_id is not null and m.position_id = t.assign_position_id)
      or (t.assign_user_id is null and t.assign_position_id is null and t.assign_role is not null and m.role = t.assign_role)
      or (t.assign_user_id is null and t.assign_position_id is null and t.assign_role is null)
    );
$$;

create function public.can_work_on(t public.tasks)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select public.is_manager(t.location_id)
      or auth.uid() in (select public.task_assignees(t));
$$;

-- ---------------------------------------------------------------------
-- Instance generation (idempotent thanks to unique(template_id, task_date))
-- ---------------------------------------------------------------------
create function public.generate_tasks_for(p_location uuid, p_date date)
returns int
language plpgsql security definer
set search_path = public
as $$
declare n int;
begin
  insert into public.tasks (
    location_id, template_id, checklist_id, task_date, title, description, due_at,
    assign_user_id, assign_position_id, assign_role, priority, requires_photo, requires_approval
  )
  select t.location_id, t.id, t.checklist_id, p_date, t.title, t.description,
         case when t.due_time is not null then (p_date + t.due_time) at time zone l.timezone end,
         t.assign_user_id, t.assign_position_id, t.assign_role, t.priority, t.requires_photo, t.requires_approval
  from public.task_templates t
  join public.locations l on l.id = t.location_id
  left join public.checklists c on c.id = t.checklist_id
  where t.location_id = p_location
    and t.active
    and (c.id is null or c.active)
    and extract(isodow from p_date)::smallint = any (t.weekdays)
  on conflict (template_id, task_date) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Called by clients when opening the app; also by cron for all locations.
create function public.ensure_today(p_location uuid)
returns int
language plpgsql security definer
set search_path = public
as $$
declare n int;
begin
  perform public.require_member(p_location);
  n := public.generate_tasks_for(p_location, public.location_today(p_location));
  perform public.scan_due_tasks(p_location);
  return n;
end;
$$;

-- Keep today's not-yet-started instances in sync when a template is edited.
create function public.trg_template_sync()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare today date := public.location_today(new.location_id);
begin
  if not new.active or (new.checklist_id is not null and not exists (
      select 1 from public.checklists where id = new.checklist_id and active)) then
    delete from public.tasks where template_id = new.id and task_date >= today and status = 'pending';
    return new;
  end if;
  update public.tasks t
     set title = new.title, description = new.description, checklist_id = new.checklist_id,
         assign_user_id = new.assign_user_id, assign_position_id = new.assign_position_id,
         assign_role = new.assign_role, priority = new.priority, requires_photo = new.requires_photo,
         requires_approval = new.requires_approval,
         due_at = case when new.due_time is not null
                       then (t.task_date + new.due_time) at time zone (select timezone from public.locations where id = new.location_id) end
   where t.template_id = new.id and t.task_date >= today and t.status = 'pending';
  -- weekday no longer included -> remove pending instance for today
  delete from public.tasks t
   where t.template_id = new.id and t.task_date >= today and t.status = 'pending'
     and not (extract(isodow from t.task_date)::smallint = any (new.weekdays));
  return new;
end;
$$;
create trigger task_templates_sync after update on public.task_templates
  for each row execute function public.trg_template_sync();

create function public.trg_checklist_sync()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if old.active and not new.active then
    delete from public.tasks
     where checklist_id = new.id and task_date >= public.location_today(new.location_id) and status = 'pending';
  end if;
  return new;
end;
$$;
create trigger checklists_sync after update on public.checklists
  for each row execute function public.trg_checklist_sync();

-- ---------------------------------------------------------------------
-- Due / overdue notifications
-- ---------------------------------------------------------------------
create function public.scan_due_tasks(p_location uuid default null)
returns void
language plpgsql security definer
set search_path = public
as $$
declare t public.tasks; u uuid;
begin
  -- due within 30 minutes -> assignees
  for t in
    select * from public.tasks
    where status in ('pending', 'in_progress') and due_at is not null
      and due_at between now() and now() + interval '30 minutes'
      and (p_location is null or location_id = p_location)
  loop
    for u in select public.task_assignees(t) loop
      perform public.notify(u, t.location_id, 'task_due_soon', 'Blíži sa termín úlohy', t.title,
                            '/ulohy?task=' || t.id, t.id, 'due_soon:' || t.id);
    end loop;
  end loop;
  -- overdue high-priority -> managers & owners
  for t in
    select * from public.tasks
    where status in ('pending', 'in_progress') and due_at is not null and due_at < now()
      and priority = 'high'
      and (p_location is null or location_id = p_location)
  loop
    for u in select user_id from public.memberships
             where location_id = t.location_id and active and role in ('owner', 'manager') loop
      perform public.notify(u, t.location_id, 'task_overdue', 'Dôležitá úloha je po termíne', t.title,
                            '/ulohy?task=' || t.id, t.id, 'overdue:' || t.id);
    end loop;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- RPC: task lifecycle (all permission checks server-side, row locks)
-- ---------------------------------------------------------------------
create function public.log_task_event(p_task public.tasks, p_type text, p_note text default null)
returns void
language sql security definer
set search_path = public
as $$
  insert into public.task_events (task_id, location_id, actor_id, type, note)
  values (p_task.id, p_task.location_id, auth.uid(), p_type, p_note);
$$;

create function public.create_task(
  p_location uuid,
  p_title text,
  p_description text default '',
  p_task_date date default null,
  p_due_at timestamptz default null,
  p_assign_user uuid default null,
  p_assign_position uuid default null,
  p_assign_role public.member_role default null,
  p_priority public.task_priority default 'normal',
  p_requires_photo boolean default false,
  p_requires_approval boolean default false,
  p_client_request_id uuid default null
)
returns public.tasks
language plpgsql security definer
set search_path = public
as $$
declare
  t public.tasks;
  u uuid;
begin
  perform public.require_manager(p_location);
  if p_client_request_id is not null then
    select * into t from public.tasks where created_by = auth.uid() and client_request_id = p_client_request_id;
    if found then return t; end if;
  end if;
  insert into public.tasks (
    location_id, task_date, title, description, due_at, assign_user_id, assign_position_id, assign_role,
    priority, requires_photo, requires_approval, created_by, client_request_id
  ) values (
    p_location,
    coalesce(p_task_date, (p_due_at at time zone (select timezone from public.locations where id = p_location))::date,
             public.location_today(p_location)),
    trim(p_title), coalesce(p_description, ''), p_due_at, p_assign_user, p_assign_position, p_assign_role,
    p_priority, p_requires_photo, p_requires_approval, auth.uid(), p_client_request_id
  ) returning * into t;
  perform public.log_task_event(t, 'created');
  for u in select public.task_assignees(t) loop
    if u is distinct from auth.uid() then
      perform public.notify(u, t.location_id, 'task_assigned', 'Nová úloha', t.title,
                            '/ulohy?task=' || t.id, t.id, 'assigned:' || t.id);
    end if;
  end loop;
  return t;
end;
$$;

create function public.update_task(
  p_task uuid,
  p_title text,
  p_description text,
  p_due_at timestamptz,
  p_assign_user uuid,
  p_assign_position uuid,
  p_assign_role public.member_role,
  p_priority public.task_priority,
  p_requires_photo boolean,
  p_requires_approval boolean
)
returns public.tasks
language plpgsql security definer
set search_path = public
as $$
declare t public.tasks; old_assignee uuid; u uuid;
begin
  select * into t from public.tasks where id = p_task for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_manager(t.location_id);
  if t.status = 'done' then perform public.app_error('task_already_done'); end if;
  old_assignee := t.assign_user_id;
  update public.tasks set
    title = trim(p_title), description = coalesce(p_description, ''), due_at = p_due_at,
    assign_user_id = p_assign_user, assign_position_id = p_assign_position, assign_role = p_assign_role,
    priority = p_priority, requires_photo = p_requires_photo, requires_approval = p_requires_approval
  where id = p_task returning * into t;
  perform public.log_task_event(t, 'updated');
  if p_assign_user is not null and p_assign_user is distinct from old_assignee then
    perform public.notify(p_assign_user, t.location_id, 'task_assigned', 'Nová úloha', t.title,
                          '/ulohy?task=' || t.id, t.id, 'assigned:' || t.id || ':' || p_assign_user);
  end if;
  return t;
end;
$$;

create function public.delete_task(p_task uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task for update;
  if not found then return; end if;
  perform public.require_manager(t.location_id);
  if t.status = 'done' then perform public.app_error('task_already_done'); end if;
  delete from public.tasks where id = p_task;
  perform public.audit(t.location_id, 'task.deleted', 'task', t.id, jsonb_build_object('title', t.title));
end;
$$;

create function public.start_task(p_task uuid)
returns public.tasks
language plpgsql security definer
set search_path = public
as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_member(t.location_id);
  if not public.can_work_on(t) then perform public.app_error('forbidden'); end if;
  if t.status <> 'pending' then return t; end if; -- idempotent
  update public.tasks set status = 'in_progress', started_by = auth.uid(), started_at = now()
   where id = p_task returning * into t;
  perform public.log_task_event(t, 'started');
  return t;
end;
$$;

create function public.complete_task(p_task uuid, p_note text default null, p_photo_path text default null)
returns public.tasks
language plpgsql security definer
set search_path = public
as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_member(t.location_id);
  if not public.can_work_on(t) then perform public.app_error('forbidden'); end if;
  if t.status in ('done', 'awaiting_approval') then return t; end if; -- idempotent / concurrent
  if t.requires_photo and coalesce(p_photo_path, '') = '' then perform public.app_error('photo_required'); end if;
  if p_photo_path is not null and split_part(p_photo_path, '/', 1) <> t.location_id::text then
    perform public.app_error('invalid_photo');
  end if;
  update public.tasks set
    status = case when t.requires_approval then 'awaiting_approval'::public.task_status else 'done'::public.task_status end,
    started_by = coalesce(started_by, auth.uid()),
    started_at = coalesce(started_at, now()),
    completed_by = auth.uid(), completed_at = now(),
    completion_note = nullif(trim(left(coalesce(p_note, ''), 1000)), ''),
    photo_path = coalesce(p_photo_path, photo_path),
    rejection_note = null
  where id = p_task returning * into t;
  perform public.log_task_event(t, 'completed', t.completion_note);
  if t.requires_approval then
    perform public.notify_roles(t.location_id, array['owner', 'manager']::public.member_role[],
      'task_needs_approval', 'Úloha čaká na schválenie', t.title, '/ulohy?task=' || t.id, t.id,
      'approval:' || t.id || ':' || t.version);
  end if;
  return t;
end;
$$;

create function public.review_task(p_task uuid, p_approve boolean, p_note text default null)
returns public.tasks
language plpgsql security definer
set search_path = public
as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_manager(t.location_id);
  if t.status <> 'awaiting_approval' then
    if t.status = 'done' and p_approve then return t; end if; -- idempotent repeat
    perform public.app_error('task_not_awaiting_approval');
  end if;
  if p_approve then
    update public.tasks set status = 'done', approved_by = auth.uid(), approved_at = now()
     where id = p_task returning * into t;
    perform public.log_task_event(t, 'approved', nullif(trim(coalesce(p_note, '')), ''));
  else
    if coalesce(trim(p_note), '') = '' then perform public.app_error('note_required'); end if;
    update public.tasks set status = 'in_progress', rejection_note = left(trim(p_note), 1000)
     where id = p_task returning * into t;
    perform public.log_task_event(t, 'rejected', t.rejection_note);
    perform public.notify(t.completed_by, t.location_id, 'task_rejected', 'Úloha vrátená na doplnenie',
                          t.title || ': ' || t.rejection_note, '/ulohy?task=' || t.id, t.id,
                          'rejected:' || t.id || ':' || t.version);
  end if;
  return t;
end;
$$;

create function public.reopen_task(p_task uuid, p_note text default null)
returns public.tasks
language plpgsql security definer
set search_path = public
as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_manager(t.location_id);
  update public.tasks set status = 'pending', completed_by = null, completed_at = null,
         approved_by = null, approved_at = null, started_by = null, started_at = null
   where id = p_task returning * into t;
  perform public.log_task_event(t, 'reopened', nullif(trim(coalesce(p_note, '')), ''));
  return t;
end;
$$;

create function public.add_task_comment(p_task uuid, p_body text, p_client_request_id uuid default null)
returns public.task_comments
language plpgsql security definer
set search_path = public
as $$
declare t public.tasks; c public.task_comments;
begin
  select * into t from public.tasks where id = p_task;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_member(t.location_id);
  insert into public.task_comments (task_id, location_id, author_id, body, client_request_id)
  values (t.id, t.location_id, auth.uid(), trim(p_body), p_client_request_id)
  on conflict (author_id, client_request_id) do nothing
  returning * into c;
  if c.id is null then
    select * into c from public.task_comments where author_id = auth.uid() and client_request_id = p_client_request_id;
  else
    perform public.log_task_event(t, 'commented', left(c.body, 200));
  end if;
  return c;
end;
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.checklists enable row level security;
alter table public.task_templates enable row level security;
alter table public.tasks enable row level security;
alter table public.task_events enable row level security;
alter table public.task_comments enable row level security;

create policy checklists_select on public.checklists for select to authenticated using (public.is_member(location_id));
create policy checklists_write on public.checklists for all to authenticated
  using (public.is_manager(location_id)) with check (public.is_manager(location_id));

create policy templates_select on public.task_templates for select to authenticated using (public.is_member(location_id));
create policy templates_write on public.task_templates for all to authenticated
  using (public.is_manager(location_id)) with check (public.is_manager(location_id));

-- tasks: read for members; writes only through RPC functions above
create policy tasks_select on public.tasks for select to authenticated using (public.is_member(location_id));
create policy task_events_select on public.task_events for select to authenticated using (public.is_member(location_id));
create policy task_comments_select on public.task_comments for select to authenticated using (public.is_member(location_id));

revoke execute on function public.generate_tasks_for(uuid, date) from public, anon, authenticated;
revoke execute on function public.scan_due_tasks(uuid) from public, anon, authenticated;
revoke execute on function public.log_task_event(public.tasks, text, text) from public, anon, authenticated;
