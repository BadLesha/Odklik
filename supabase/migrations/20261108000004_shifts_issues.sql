-- =====================================================================
-- Shifts, handovers, issue reports, simplified replacements
-- =====================================================================

create type public.shift_status as enum ('planned', 'active', 'closed');
create type public.issue_status as enum ('open', 'in_progress', 'resolved');

create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 60),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  responsible_id uuid references public.profiles (id) on delete set null,
  status public.shift_status not null default 'planned',
  started_at timestamptz,
  started_by uuid references public.profiles (id) on delete set null,
  ended_at timestamptz,
  ended_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '24 hours'),
  unique (location_id, id)
);
create index shifts_loc_time_idx on public.shifts (location_id, starts_at desc);

create table public.shift_members (
  shift_id uuid not null references public.shifts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  primary key (shift_id, user_id)
);

create table public.handovers (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  shift_id uuid references public.shifts (id) on delete set null,
  from_user_id uuid references public.profiles (id) on delete set null,
  to_user_id uuid references public.profiles (id) on delete set null,
  message text not null default '' check (char_length(message) <= 3000),
  important boolean not null default false,
  open_tasks jsonb not null default '[]'::jsonb,       -- snapshot of unfinished tasks
  closing_summary jsonb not null default '{}'::jsonb,  -- closing checklist done/total
  accepted_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  accept_note text check (char_length(accept_note) <= 1000),
  client_request_id uuid,
  created_at timestamptz not null default now(),
  unique (from_user_id, client_request_id)
);
create index handovers_loc_idx on public.handovers (location_id, created_at desc);

create table public.issues (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 200),
  description text not null default '' check (char_length(description) <= 3000),
  category text not null default 'equipment' check (category in ('equipment', 'supplies', 'hygiene', 'safety', 'other')),
  priority public.task_priority not null default 'normal',
  status public.issue_status not null default 'open',
  photo_path text,
  reported_by uuid references public.profiles (id) on delete set null,
  assigned_to uuid references public.profiles (id) on delete set null,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  client_request_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (reported_by, client_request_id)
);
create index issues_loc_idx on public.issues (location_id, status, created_at desc);

create table public.issue_events (
  id bigint generated always as identity primary key,
  issue_id uuid not null references public.issues (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  type text not null,
  from_status public.issue_status,
  to_status public.issue_status,
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index issue_events_issue_idx on public.issue_events (issue_id, created_at);

create table public.absences (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  reason text not null default '' check (char_length(reason) <= 300),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.shift_offers (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  shift_id uuid not null references public.shifts (id) on delete cascade,
  absence_id uuid references public.absences (id) on delete set null,
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'filled', 'cancelled')),
  filled_by uuid references public.profiles (id) on delete set null,
  filled_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.shift_offer_responses (
  offer_id uuid not null references public.shift_offers (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (offer_id, user_id)
);

create trigger issues_touch before update on public.issues for each row execute function public.trg_touch();

-- ---------------------------------------------------------------------
-- RLS (reads for members; writes through RPC only)
-- ---------------------------------------------------------------------
alter table public.shifts enable row level security;
alter table public.shift_members enable row level security;
alter table public.handovers enable row level security;
alter table public.issues enable row level security;
alter table public.issue_events enable row level security;
alter table public.absences enable row level security;
alter table public.shift_offers enable row level security;
alter table public.shift_offer_responses enable row level security;

create policy shifts_select on public.shifts for select to authenticated using (public.is_member(location_id));
create policy shift_members_select on public.shift_members for select to authenticated using (public.is_member(location_id));
create policy handovers_select on public.handovers for select to authenticated using (public.is_member(location_id));
create policy issues_select on public.issues for select to authenticated using (public.is_member(location_id));
create policy issue_events_select on public.issue_events for select to authenticated using (public.is_member(location_id));
create policy absences_select on public.absences for select to authenticated using (public.is_manager(location_id));
create policy offers_select on public.shift_offers for select to authenticated using (public.is_member(location_id));
create policy offer_responses_select on public.shift_offer_responses for select to authenticated
  using (user_id = auth.uid() or public.is_manager(location_id));

-- ---------------------------------------------------------------------
-- Shifts
-- ---------------------------------------------------------------------
create function public.create_shift(
  p_location uuid, p_name text, p_starts timestamptz, p_ends timestamptz,
  p_responsible uuid, p_members uuid[] default '{}'
)
returns public.shifts
language plpgsql security definer
set search_path = public
as $$
declare s public.shifts; u uuid;
begin
  perform public.require_manager(p_location);
  perform public.assert_member_of(p_location, p_responsible);
  insert into public.shifts (location_id, name, starts_at, ends_at, responsible_id, created_by)
  values (p_location, coalesce(trim(p_name), ''), p_starts, p_ends, p_responsible, auth.uid())
  returning * into s;
  foreach u in array coalesce(p_members, '{}') || case when p_responsible is null then '{}'::uuid[] else array[p_responsible] end loop
    perform public.assert_member_of(p_location, u);
    insert into public.shift_members (shift_id, user_id, location_id) values (s.id, u, p_location)
    on conflict do nothing;
  end loop;
  perform public.audit(p_location, 'shift.created', 'shift', s.id);
  return s;
end;
$$;

create function public.delete_shift(p_shift uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare s public.shifts;
begin
  select * into s from public.shifts where id = p_shift for update;
  if not found then return; end if;
  perform public.require_manager(s.location_id);
  if s.status <> 'planned' then perform public.app_error('shift_not_planned'); end if;
  delete from public.shifts where id = p_shift;
end;
$$;

-- Start a planned shift, or (p_shift null) start an ad-hoc shift now.
create function public.start_shift(p_location uuid, p_shift uuid default null, p_name text default null)
returns public.shifts
language plpgsql security definer
set search_path = public
as $$
declare s public.shifts; uid uuid := public.require_auth();
begin
  perform public.require_member(p_location);
  if p_shift is null then
    select * into s from public.shifts
     where location_id = p_location and status = 'active' and responsible_id = uid;
    if found then return s; end if; -- already running
    insert into public.shifts (location_id, name, starts_at, ends_at, responsible_id, status, started_at, started_by, created_by)
    values (p_location, coalesce(nullif(trim(p_name), ''), 'Zmena'), now(), now() + interval '12 hours',
            uid, 'active', now(), uid, uid)
    returning * into s;
    insert into public.shift_members (shift_id, user_id, location_id) values (s.id, uid, p_location) on conflict do nothing;
  else
    select * into s from public.shifts where id = p_shift and location_id = p_location for update;
    if not found then perform public.app_error('not_found'); end if;
    if s.status = 'active' then return s; end if;
    if s.status = 'closed' then perform public.app_error('shift_closed'); end if;
    if not (public.is_manager(p_location) or s.responsible_id = uid
            or exists (select 1 from public.shift_members where shift_id = s.id and user_id = uid)) then
      perform public.app_error('forbidden');
    end if;
    update public.shifts set status = 'active', started_at = now(), started_by = uid,
           responsible_id = coalesce(responsible_id, uid)
     where id = s.id returning * into s;
  end if;
  perform public.audit(p_location, 'shift.started', 'shift', s.id);
  return s;
end;
$$;

-- Close the shift and create a handover with a snapshot of unfinished work.
create function public.create_handover(
  p_location uuid,
  p_shift uuid,
  p_message text,
  p_important boolean default false,
  p_to_user uuid default null,
  p_client_request_id uuid default null
)
returns public.handovers
language plpgsql security definer
set search_path = public
as $$
declare
  uid uuid := public.require_auth();
  h public.handovers;
  s public.shifts;
  today date;
  snapshot jsonb;
  closing jsonb;
begin
  perform public.require_member(p_location);
  perform public.assert_member_of(p_location, p_to_user);
  if p_client_request_id is not null then
    select * into h from public.handovers where from_user_id = uid and client_request_id = p_client_request_id;
    if found then return h; end if;
  end if;
  if p_shift is not null then
    select * into s from public.shifts where id = p_shift and location_id = p_location for update;
    if not found then perform public.app_error('not_found'); end if;
    if not (public.is_manager(p_location) or s.responsible_id = uid
            or exists (select 1 from public.shift_members where shift_id = s.id and user_id = uid)) then
      perform public.app_error('forbidden');
    end if;
  end if;

  today := public.location_today(p_location);
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'status', t.status,
                                               'priority', t.priority, 'due_at', t.due_at) order by t.due_at nulls last), '[]')
    into snapshot
  from public.tasks t
  where t.location_id = p_location and t.task_date = today and t.status <> 'done';

  select jsonb_build_object(
           'total', count(*),
           'done', count(*) filter (where t.status = 'done'),
           'open', coalesce(jsonb_agg(t.title) filter (where t.status <> 'done'), '[]'))
    into closing
  from public.tasks t
  join public.checklists c on c.id = t.checklist_id
  where t.location_id = p_location and t.task_date = today and c.day_part = 'closing';

  insert into public.handovers (location_id, shift_id, from_user_id, to_user_id, message, important,
                                open_tasks, closing_summary, client_request_id)
  values (p_location, p_shift, uid, p_to_user, left(coalesce(trim(p_message), ''), 3000), coalesce(p_important, false),
          snapshot, closing, p_client_request_id)
  returning * into h;

  if p_shift is not null and s.status <> 'closed' then
    update public.shifts set status = 'closed', ended_at = now(), ended_by = uid where id = p_shift;
  end if;

  if p_to_user is not null then
    perform public.notify(p_to_user, p_location, 'handover_new', 'Odovzdávka zmeny pre vás',
      left(h.message, 200), '/odovzdavka', h.id, 'handover:' || h.id);
  end if;
  perform public.notify_roles(p_location, array['owner', 'manager']::public.member_role[], 'handover_new',
    'Nová odovzdávka zmeny', left(h.message, 200), '/odovzdavka', h.id, 'handover:' || h.id);
  perform public.audit(p_location, 'handover.created', 'handover', h.id);
  return h;
end;
$$;

create function public.accept_handover(p_handover uuid, p_note text default null, p_start_shift boolean default true)
returns public.handovers
language plpgsql security definer
set search_path = public
as $$
declare h public.handovers; uid uuid := public.require_auth();
begin
  select * into h from public.handovers where id = p_handover for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_member(h.location_id);
  if h.accepted_at is not null then
    if h.accepted_by = uid then return h; end if;
    perform public.app_error('handover_already_accepted');
  end if;
  if h.from_user_id = uid then perform public.app_error('cannot_accept_own_handover'); end if;
  if h.to_user_id is not null and h.to_user_id <> uid and not public.is_manager(h.location_id) then
    perform public.app_error('forbidden');
  end if;
  update public.handovers set accepted_by = uid, accepted_at = now(),
         accept_note = nullif(trim(left(coalesce(p_note, ''), 1000)), '')
   where id = p_handover returning * into h;
  if p_start_shift then
    perform public.start_shift(h.location_id, null, null);
  end if;
  perform public.notify(h.from_user_id, h.location_id, 'handover_accepted', 'Odovzdávka bola prijatá',
    coalesce((select full_name from public.profiles where id = uid), '') || ' prevzal(a) zmenu.',
    '/odovzdavka', h.id, 'handover_accepted:' || h.id);
  perform public.audit(h.location_id, 'handover.accepted', 'handover', h.id);
  return h;
end;
$$;

-- ---------------------------------------------------------------------
-- Issues
-- ---------------------------------------------------------------------
create function public.create_issue(
  p_location uuid, p_title text, p_description text, p_category text,
  p_priority public.task_priority, p_photo_path text default null, p_client_request_id uuid default null
)
returns public.issues
language plpgsql security definer
set search_path = public
as $$
declare i public.issues; uid uuid := public.require_auth();
begin
  perform public.require_member(p_location);
  if p_client_request_id is not null then
    select * into i from public.issues where reported_by = uid and client_request_id = p_client_request_id;
    if found then return i; end if;
  end if;
  if p_photo_path is not null and split_part(p_photo_path, '/', 1) <> p_location::text then
    perform public.app_error('invalid_photo');
  end if;
  insert into public.issues (location_id, title, description, category, priority, photo_path, reported_by, client_request_id)
  values (p_location, trim(p_title), coalesce(p_description, ''), coalesce(p_category, 'other'), p_priority,
          p_photo_path, uid, p_client_request_id)
  returning * into i;
  insert into public.issue_events (issue_id, location_id, actor_id, type, to_status)
  values (i.id, p_location, uid, 'created', 'open');
  perform public.notify_roles(p_location, array['owner', 'manager']::public.member_role[], 'issue_new',
    case when i.priority = 'high' then 'Naliehavé hlásenie: ' else 'Nové hlásenie: ' end || i.title,
    left(i.description, 200), '/hlasenia?issue=' || i.id, i.id, 'issue:' || i.id);
  return i;
end;
$$;

create function public.update_issue(
  p_issue uuid, p_status public.issue_status, p_assigned_to uuid, p_note text default null
)
returns public.issues
language plpgsql security definer
set search_path = public
as $$
declare i public.issues; old public.issues; uid uuid := public.require_auth();
begin
  select * into old from public.issues where id = p_issue for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_member(old.location_id);
  -- managers may change anything; the assignee may change status only
  if not public.is_manager(old.location_id) then
    if old.assigned_to is distinct from uid or p_assigned_to is distinct from old.assigned_to then
      perform public.app_error('forbidden');
    end if;
  end if;
  perform public.assert_member_of(old.location_id, p_assigned_to);
  update public.issues set
    status = p_status,
    assigned_to = p_assigned_to,
    resolved_by = case when p_status = 'resolved' then coalesce(case when old.status = 'resolved' then old.resolved_by end, uid) end,
    resolved_at = case when p_status = 'resolved' then coalesce(case when old.status = 'resolved' then old.resolved_at end, now()) end
  where id = p_issue returning * into i;
  if old.status is distinct from i.status or nullif(trim(coalesce(p_note, '')), '') is not null
     or old.assigned_to is distinct from i.assigned_to then
    insert into public.issue_events (issue_id, location_id, actor_id, type, from_status, to_status, note)
    values (i.id, i.location_id, uid,
            case when old.assigned_to is distinct from i.assigned_to and old.status = i.status then 'assigned'
                 when old.status is distinct from i.status then 'status' else 'note' end,
            old.status, i.status, nullif(trim(left(coalesce(p_note, ''), 1000)), ''));
  end if;
  if i.assigned_to is not null and i.assigned_to is distinct from old.assigned_to and i.assigned_to <> uid then
    perform public.notify(i.assigned_to, i.location_id, 'issue_assigned', 'Bolo vám pridelené hlásenie', i.title,
                          '/hlasenia?issue=' || i.id, i.id, 'issue_assigned:' || i.id || ':' || i.assigned_to);
  end if;
  if old.status <> 'resolved' and i.status = 'resolved' and i.reported_by is distinct from uid then
    perform public.notify(i.reported_by, i.location_id, 'issue_resolved', 'Hlásenie vyriešené', i.title,
                          '/hlasenia?issue=' || i.id, i.id, 'issue_resolved:' || i.id);
  end if;
  return i;
end;
$$;

-- ---------------------------------------------------------------------
-- Simplified replacements
-- ---------------------------------------------------------------------
create function public.report_absence(p_shift uuid, p_user uuid, p_reason text, p_offer boolean default true)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare s public.shifts; a uuid; o uuid;
begin
  select * into s from public.shifts where id = p_shift for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_manager(s.location_id);
  perform public.assert_member_of(s.location_id, p_user);
  insert into public.absences (location_id, shift_id, user_id, reason, created_by)
  values (s.location_id, s.id, p_user, left(coalesce(p_reason, ''), 300), auth.uid()) returning id into a;
  delete from public.shift_members where shift_id = s.id and user_id = p_user;
  if s.responsible_id = p_user then update public.shifts set responsible_id = null where id = s.id; end if;
  perform public.audit(s.location_id, 'absence.reported', 'shift', s.id, jsonb_build_object('user_id', p_user));
  if p_offer then
    insert into public.shift_offers (location_id, shift_id, absence_id, note, created_by)
    values (s.location_id, s.id, a, left(coalesce(p_reason, ''), 500), auth.uid()) returning id into o;
    perform public.notify_roles(s.location_id, array['employee', 'manager']::public.member_role[], 'shift_offer',
      'Voľná zmena', coalesce(nullif(s.name, ''), 'Zmena') || ' – ' ||
        to_char(s.starts_at at time zone (select timezone from public.locations where id = s.location_id), 'DD.MM. HH24:MI'),
      '/zmeny', o, 'offer:' || o);
  end if;
  return a;
end;
$$;

create function public.respond_to_offer(p_offer uuid, p_interested boolean default true)
returns void
language plpgsql security definer
set search_path = public
as $$
declare o public.shift_offers; uid uuid := public.require_auth();
begin
  select * into o from public.shift_offers where id = p_offer;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_member(o.location_id);
  if o.status <> 'open' then perform public.app_error('offer_closed'); end if;
  if p_interested then
    insert into public.shift_offer_responses (offer_id, user_id, location_id) values (o.id, uid, o.location_id)
    on conflict do nothing;
    perform public.notify(o.created_by, o.location_id, 'offer_response', 'Záujem o voľnú zmenu',
      coalesce((select full_name from public.profiles where id = uid), '') || ' môže zobrať zmenu.',
      '/zmeny', o.id, 'offer_resp:' || o.id || ':' || uid);
  else
    delete from public.shift_offer_responses where offer_id = o.id and user_id = uid;
  end if;
end;
$$;

create function public.confirm_replacement(p_offer uuid, p_user uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare o public.shift_offers;
begin
  select * into o from public.shift_offers where id = p_offer for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_manager(o.location_id);
  if o.status <> 'open' then perform public.app_error('offer_closed'); end if;
  if not exists (select 1 from public.shift_offer_responses where offer_id = o.id and user_id = p_user) then
    perform public.app_error('no_response_from_user');
  end if;
  update public.shift_offers set status = 'filled', filled_by = p_user, filled_at = now() where id = o.id;
  insert into public.shift_members (shift_id, user_id, location_id) values (o.shift_id, p_user, o.location_id)
  on conflict do nothing;
  update public.shifts set responsible_id = coalesce(responsible_id, p_user) where id = o.shift_id;
  perform public.notify(p_user, o.location_id, 'offer_confirmed', 'Zástup potvrdený',
    'Zmena je vaša.', '/zmeny', o.id, 'offer_confirmed:' || o.id);
  perform public.audit(o.location_id, 'replacement.confirmed', 'shift_offer', o.id, jsonb_build_object('user_id', p_user));
end;
$$;

create function public.cancel_offer(p_offer uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare o public.shift_offers;
begin
  select * into o from public.shift_offers where id = p_offer for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_manager(o.location_id);
  update public.shift_offers set status = 'cancelled' where id = o.id and status = 'open';
end;
$$;
