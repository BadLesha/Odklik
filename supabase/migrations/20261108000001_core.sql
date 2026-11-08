-- =====================================================================
-- Odklik – core: profiles, locations (tenants), memberships, positions,
-- invitations, audit log, helper functions.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create type public.member_role as enum ('owner', 'manager', 'employee');

-- ---------------------------------------------------------------------
-- Profiles (minimal personal data: display name only)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 100),
  locale text not null default 'sk' check (locale ~ '^[a-z]{2}$'),
  created_at timestamptz not null default now()
);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(trim(new.raw_user_meta_data ->> 'full_name'), ''), 100))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Locations (tenant)
-- ---------------------------------------------------------------------
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  kind text not null default 'cafe' check (kind in ('cafe', 'restaurant', 'bakery', 'other')),
  timezone text not null default 'Europe/Bratislava',
  opening_time time,
  closing_time time,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.positions (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  description text not null default '' check (char_length(description) <= 500),
  created_at timestamptz not null default now(),
  unique (location_id, name),
  unique (location_id, id)
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null default 'employee',
  position_id uuid,
  mentor_id uuid references public.profiles (id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (location_id, user_id),
  foreign key (location_id, position_id) references public.positions (location_id, id) on delete set null (position_id)
);
create index memberships_user_idx on public.memberships (user_id) where active;

-- ---------------------------------------------------------------------
-- Helper functions used by RLS and RPCs
-- ---------------------------------------------------------------------
create function public.is_member(loc uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.location_id = loc and m.user_id = auth.uid() and m.active
  );
$$;

create function public.has_role(loc uuid, roles public.member_role[])
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.location_id = loc and m.user_id = auth.uid() and m.active and m.role = any (roles)
  );
$$;

create function public.is_manager(loc uuid)
returns boolean
language sql stable
as $$ select public.has_role(loc, array['owner', 'manager']::public.member_role[]); $$;

create function public.shares_location(other uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships a
    join public.memberships b on a.location_id = b.location_id
    where a.user_id = auth.uid() and a.active and b.user_id = other
  );
$$;

-- Raise a typed application error. Message = stable code the client maps to text.
create function public.app_error(code text)
returns void
language plpgsql
as $$
begin
  raise exception using errcode = 'P0001', message = code;
end;
$$;

create function public.require_auth()
returns uuid
language plpgsql stable
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then perform public.app_error('not_authenticated'); end if;
  return uid;
end;
$$;

create function public.require_member(loc uuid)
returns void
language plpgsql stable
as $$
begin
  perform public.require_auth();
  if not public.is_member(loc) then perform public.app_error('forbidden'); end if;
end;
$$;

create function public.require_manager(loc uuid)
returns void
language plpgsql stable
as $$
begin
  perform public.require_auth();
  if not public.is_manager(loc) then perform public.app_error('forbidden'); end if;
end;
$$;

create function public.require_owner(loc uuid)
returns void
language plpgsql stable
as $$
begin
  perform public.require_auth();
  if not public.has_role(loc, array['owner']::public.member_role[]) then
    perform public.app_error('forbidden');
  end if;
end;
$$;

create function public.location_today(loc uuid)
returns date
language sql stable
as $$
  select (now() at time zone l.timezone)::date from public.locations l where l.id = loc;
$$;

-- Validate that a user is an active member of the location (for assignments).
create function public.assert_member_of(loc uuid, uid uuid)
returns void
language plpgsql stable security definer
set search_path = public
as $$
begin
  if uid is not null and not exists (
    select 1 from public.memberships where location_id = loc and user_id = uid and active
  ) then
    perform public.app_error('invalid_assignee');
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Audit log (written only from security definer functions / triggers)
-- ---------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  location_id uuid references public.locations (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_loc_idx on public.audit_log (location_id, created_at desc);

create function public.audit(loc uuid, action text, entity text, entity_id uuid, details jsonb default '{}'::jsonb)
returns void
language sql security definer
set search_path = public
as $$
  insert into public.audit_log (location_id, actor_id, action, entity, entity_id, details)
  values (loc, auth.uid(), action, entity, entity_id, coalesce(details, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------
-- Invitations (token stored only as sha256 hash, single use, expiring)
-- ---------------------------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  role public.member_role not null default 'employee' check (role <> 'owner'),
  position_id uuid,
  label text not null default '' check (char_length(label) <= 100),
  token_hash text not null unique,
  created_by uuid references public.profiles (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (location_id, position_id) references public.positions (location_id, id) on delete set null (position_id)
);

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.locations enable row level security;
alter table public.positions enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.audit_log enable row level security;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_location(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy locations_select on public.locations for select to authenticated
  using (public.is_member(id));
create policy locations_update on public.locations for update to authenticated
  using (public.has_role(id, array['owner']::public.member_role[]))
  with check (public.has_role(id, array['owner']::public.member_role[]));

create policy positions_select on public.positions for select to authenticated
  using (public.is_member(location_id));
create policy positions_write on public.positions for all to authenticated
  using (public.has_role(location_id, array['owner']::public.member_role[]))
  with check (public.has_role(location_id, array['owner']::public.member_role[]));

create policy memberships_select on public.memberships for select to authenticated
  using (user_id = auth.uid() or public.is_member(location_id));

create policy invitations_select on public.invitations for select to authenticated
  using (public.is_manager(location_id));

create policy audit_select on public.audit_log for select to authenticated
  using (public.is_manager(location_id));

-- Column-level protection: profiles may only change name/locale.
revoke update on public.profiles from authenticated;
grant update (full_name, locale) on public.profiles to authenticated;
revoke update on public.locations from authenticated;
grant update (name, kind, timezone, opening_time, closing_time) on public.locations to authenticated;

-- ---------------------------------------------------------------------
-- RPC: locations & membership management
-- ---------------------------------------------------------------------
create function public.create_location(
  p_name text,
  p_kind text default 'cafe',
  p_timezone text default 'Europe/Bratislava',
  p_opening time default null,
  p_closing time default null
)
returns public.locations
language plpgsql security definer
set search_path = public
as $$
declare
  uid uuid := public.require_auth();
  loc public.locations;
begin
  if (select count(*) from public.memberships where user_id = uid and role = 'owner') >= 10 then
    perform public.app_error('too_many_locations');
  end if;
  if not exists (select 1 from pg_timezone_names where name = p_timezone) then
    perform public.app_error('invalid_timezone');
  end if;
  insert into public.locations (name, kind, timezone, opening_time, closing_time, created_by)
  values (trim(p_name), p_kind, p_timezone, p_opening, p_closing, uid)
  returning * into loc;
  insert into public.memberships (location_id, user_id, role) values (loc.id, uid, 'owner');
  perform public.audit(loc.id, 'location.created', 'location', loc.id, jsonb_build_object('name', loc.name));
  return loc;
end;
$$;

create function public.create_invitation(
  p_location uuid,
  p_role public.member_role default 'employee',
  p_position uuid default null,
  p_label text default ''
)
returns jsonb
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  token text := encode(gen_random_bytes(24), 'hex');
  inv public.invitations;
begin
  perform public.require_manager(p_location);
  if p_role = 'owner' then perform public.app_error('invalid_role'); end if;
  -- managers may invite employees only; owners may invite managers too
  if p_role = 'manager' and not public.has_role(p_location, array['owner']::public.member_role[]) then
    perform public.app_error('forbidden');
  end if;
  if (select count(*) from public.invitations
      where location_id = p_location and created_at > now() - interval '1 day') >= 50 then
    perform public.app_error('rate_limited');
  end if;
  insert into public.invitations (location_id, role, position_id, label, token_hash, created_by)
  values (p_location, p_role, p_position, left(coalesce(p_label, ''), 100),
          encode(digest(token, 'sha256'), 'hex'), auth.uid())
  returning * into inv;
  perform public.audit(p_location, 'invitation.created', 'invitation', inv.id,
                       jsonb_build_object('role', p_role, 'label', inv.label));
  return jsonb_build_object('id', inv.id, 'token', token, 'expires_at', inv.expires_at);
end;
$$;

-- Public preview of an invitation (shown on the invite landing page).
create function public.get_invitation(p_token text)
returns jsonb
language plpgsql stable security definer
set search_path = public, extensions
as $$
declare r record;
begin
  select i.role, i.expires_at, i.accepted_at, i.revoked_at, l.name as location_name, p.name as position_name
    into r
  from public.invitations i
  join public.locations l on l.id = i.location_id
  left join public.positions p on p.id = i.position_id
  where i.token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if not found then return null; end if;
  return jsonb_build_object(
    'location_name', r.location_name,
    'position_name', r.position_name,
    'role', r.role,
    'valid', r.accepted_at is null and r.revoked_at is null and r.expires_at > now()
  );
end;
$$;

create function public.revoke_invitation(p_invitation uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare inv public.invitations;
begin
  select * into inv from public.invitations where id = p_invitation for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_manager(inv.location_id);
  update public.invitations set revoked_at = now() where id = p_invitation and accepted_at is null;
  perform public.audit(inv.location_id, 'invitation.revoked', 'invitation', inv.id);
end;
$$;

-- notifications are defined later; accept_invitation calls notify via dynamic dependency.
create function public.accept_invitation(p_token text)
returns uuid
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  uid uuid := public.require_auth();
  inv public.invitations;
  existing public.memberships;
begin
  select * into inv from public.invitations
  where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex')
  for update;
  if not found then perform public.app_error('invitation_invalid'); end if;
  if inv.accepted_by = uid then return inv.location_id; end if; -- idempotent repeat
  if inv.accepted_at is not null or inv.revoked_at is not null or inv.expires_at <= now() then
    perform public.app_error('invitation_invalid');
  end if;

  select * into existing from public.memberships where location_id = inv.location_id and user_id = uid;
  if found then
    if existing.active then perform public.app_error('already_member'); end if;
    update public.memberships
       set active = true, role = inv.role, position_id = inv.position_id
     where id = existing.id;
  else
    insert into public.memberships (location_id, user_id, role, position_id)
    values (inv.location_id, uid, inv.role, inv.position_id);
  end if;

  update public.invitations set accepted_by = uid, accepted_at = now() where id = inv.id;
  perform public.audit(inv.location_id, 'invitation.accepted', 'invitation', inv.id);
  perform public.notify_roles(inv.location_id, array['owner', 'manager']::public.member_role[],
    'member_joined', 'Nový člen tímu',
    coalesce(nullif((select full_name from public.profiles where id = uid), ''), 'Nový zamestnanec') || ' sa pridal(a) do prevádzky.',
    '/zamestnanci', uid, null);
  return inv.location_id;
end;
$$;

create function public.update_member(
  p_membership uuid,
  p_role public.member_role,
  p_position uuid,
  p_mentor uuid
)
returns void
language plpgsql security definer
set search_path = public
as $$
declare m public.memberships;
begin
  select * into m from public.memberships where id = p_membership for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_owner(m.location_id);
  if p_mentor = m.user_id then perform public.app_error('invalid_mentor'); end if;
  perform public.assert_member_of(m.location_id, p_mentor);
  if m.role = 'owner' and p_role <> 'owner' and (
    select count(*) from public.memberships where location_id = m.location_id and role = 'owner' and active
  ) <= 1 then
    perform public.app_error('last_owner');
  end if;
  update public.memberships
     set role = p_role, position_id = p_position, mentor_id = p_mentor
   where id = p_membership;
  perform public.audit(m.location_id, 'member.updated', 'membership', m.id,
    jsonb_build_object('role', p_role, 'position_id', p_position, 'mentor_id', p_mentor));
end;
$$;

create function public.set_member_active(p_membership uuid, p_active boolean)
returns void
language plpgsql security definer
set search_path = public
as $$
declare m public.memberships;
begin
  select * into m from public.memberships where id = p_membership for update;
  if not found then perform public.app_error('not_found'); end if;
  perform public.require_owner(m.location_id);
  if m.user_id = auth.uid() then perform public.app_error('cannot_deactivate_self'); end if;
  update public.memberships set active = p_active where id = p_membership;
  perform public.audit(m.location_id, case when p_active then 'member.activated' else 'member.deactivated' end,
                       'membership', m.id);
end;
$$;

create function public.leave_location(p_location uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
declare uid uuid := public.require_auth();
begin
  if public.has_role(p_location, array['owner']::public.member_role[]) and (
    select count(*) from public.memberships where location_id = p_location and role = 'owner' and active
  ) <= 1 then
    perform public.app_error('last_owner');
  end if;
  update public.memberships set active = false where location_id = p_location and user_id = uid;
  perform public.audit(p_location, 'member.left', 'membership', null);
end;
$$;

-- Account deletion (GDPR). History rows keep their data but lose the link to the person.
create function public.delete_my_account()
returns void
language plpgsql security definer
set search_path = public, auth
as $$
declare
  uid uuid := public.require_auth();
  loc record;
begin
  for loc in
    select m.location_id from public.memberships m where m.user_id = uid and m.role = 'owner' and m.active
  loop
    if (select count(*) from public.memberships
        where location_id = loc.location_id and role = 'owner' and active and user_id <> uid) = 0 then
      if exists (select 1 from public.memberships
                 where location_id = loc.location_id and active and user_id <> uid) then
        perform public.app_error('transfer_ownership_first');
      end if;
      delete from public.locations where id = loc.location_id; -- sole member: remove whole tenant
    end if;
  end loop;
  delete from auth.users where id = uid;
end;
$$;

create function public.delete_location(p_location uuid, p_confirm_name text)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  perform public.require_owner(p_location);
  if not exists (select 1 from public.locations where id = p_location and name = p_confirm_name) then
    perform public.app_error('confirm_mismatch');
  end if;
  delete from public.locations where id = p_location;
end;
$$;

revoke execute on function public.audit(uuid, text, text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.get_invitation(text) to anon, authenticated;
