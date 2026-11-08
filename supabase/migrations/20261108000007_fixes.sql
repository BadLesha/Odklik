-- Owners may delete their own unapplied setup drafts ("Zahodiť návrh").
create policy sp_delete on public.setup_proposals for delete to authenticated
  using (public.has_role(location_id, array['owner']::public.member_role[]) and status = 'draft');

-- Editing a verified hygiene form by a non-owner resets the verification,
-- so changed limits are always re-approved by the owner / responsible person.
create or replace function public.trg_log_form_verify()
returns trigger
language plpgsql
as $$
declare is_owner boolean := public.has_role(new.location_id, array['owner']::public.member_role[]);
begin
  if auth.uid() is null then return new; end if;
  if new.verified and (tg_op = 'INSERT' or not old.verified) and not is_owner then
    perform public.app_error('forbidden');
  end if;
  if tg_op = 'UPDATE' and old.verified and new.verified and not is_owner
     and (new.fields is distinct from old.fields or new.name is distinct from old.name) then
    new.verified := false;
  end if;
  return new;
end;
$$;
