-- =====================================================================
-- In-app notifications (+ table prepared for future web push)
-- =====================================================================

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  title text not null,
  body text not null default '',
  link text,
  entity_id uuid,
  dedup_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedup_key)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- Future web push: a delivery worker (Edge Function on a DB webhook) will read
-- new notifications and send them to these subscriptions.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;

create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create function public.notify(
  p_user uuid, p_location uuid, p_type text, p_title text, p_body text,
  p_link text, p_entity uuid, p_dedup text
)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, location_id, type, title, body, link, entity_id, dedup_key)
  values (p_user, p_location, p_type, left(p_title, 200), left(coalesce(p_body, ''), 1000), p_link, p_entity, p_dedup)
  on conflict (user_id, dedup_key) do nothing;
end;
$$;

create function public.notify_roles(
  p_location uuid, p_roles public.member_role[], p_type text, p_title text, p_body text,
  p_link text, p_entity uuid, p_dedup text
)
returns void
language plpgsql security definer
set search_path = public
as $$
declare r record;
begin
  for r in
    select user_id from public.memberships
    where location_id = p_location and active and role = any (p_roles)
      and user_id is distinct from auth.uid()
  loop
    perform public.notify(r.user_id, p_location, p_type, p_title, p_body, p_link, p_entity, p_dedup);
  end loop;
end;
$$;

create function public.mark_notifications_read(p_ids uuid[] default null)
returns void
language sql security definer
set search_path = public
as $$
  update public.notifications
     set read_at = now()
   where user_id = auth.uid() and read_at is null
     and (p_ids is null or id = any (p_ids));
$$;

revoke execute on function public.notify(uuid, uuid, text, text, text, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.notify_roles(uuid, public.member_role[], text, text, text, text, uuid, text) from public, anon, authenticated;
