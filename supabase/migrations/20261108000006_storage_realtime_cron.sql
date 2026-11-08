-- =====================================================================
-- Storage (private photos), realtime publication, scheduled jobs
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Path layout: {location_id}/{kind}/{uuid}.{ext}
create function public.storage_location(object_name text)
returns uuid
language plpgsql immutable
as $$
begin
  return split_part(object_name, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

create policy photos_select on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.is_member(public.storage_location(name)));
create policy photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_member(public.storage_location(name)));
create policy photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (owner_id = auth.uid()::text or public.has_role(public.storage_location(name), array['owner']::public.member_role[])));

-- Realtime: RLS applies to postgres_changes subscriptions.
alter publication supabase_realtime add table
  public.tasks, public.issues, public.handovers, public.notifications, public.shifts,
  public.shift_offers, public.memberships, public.log_entries;

-- Scheduled jobs (pg_cron). Optional: the app also generates tasks lazily via ensure_today().
create function public.cron_daily_tasks()
returns void
language plpgsql security definer
set search_path = public
as $$
declare l record;
begin
  for l in select id from public.locations loop
    perform public.generate_tasks_for(l.id, public.location_today(l.id));
  end loop;
end;
$$;
revoke execute on function public.cron_daily_tasks() from public, anon, authenticated;

do $$
begin
  create extension if not exists pg_cron;
  perform cron.schedule('odklik-generate-tasks', '5,35 * * * *', 'select public.cron_daily_tasks()');
  perform cron.schedule('odklik-scan-due', '*/5 * * * *', 'select public.scan_due_tasks(null)');
exception when others then
  raise notice 'pg_cron not available (%). Tasks are generated lazily on app load.', sqlerrm;
end;
$$;
