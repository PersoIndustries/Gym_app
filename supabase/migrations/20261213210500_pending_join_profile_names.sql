-- Staff who can review join requests must see the applicant's name.
-- Pending applicants are not tenant_members yet, so profiles RLS hid them
-- (except platform admins). Restrictive + permissive policies both need the hole.

create or replace function public.can_read_pending_join_profile(_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tenant_join_requests j
    where j.user_id = _user
      and j.status = 'pending'
      and public.has_tenant_permission(auth.uid(), j.tenant_id, 'members.review_join')
  );
$$;

revoke all on function public.can_read_pending_join_profile(uuid) from public, anon;
grant execute on function public.can_read_pending_join_profile(uuid) to authenticated;

drop policy if exists "reviewers read pending join profiles" on public.profiles;
create policy "reviewers read pending join profiles" on public.profiles
  for select to authenticated
  using (public.can_read_pending_join_profile(id));

drop policy if exists "active quota profiles" on public.profiles;
create policy "active quota profiles" on public.profiles as restrictive
  for select to authenticated
  using (
    id = auth.uid()
    or public.is_platform_admin(auth.uid())
    or exists (
      select 1 from public.tenant_members m
      where m.user_id = profiles.id and public.has_box_content_access(m.tenant_id)
    )
    or public.can_read_pending_join_profile(id)
  );

drop policy if exists "joinreq read" on public.tenant_join_requests;
create policy "joinreq read" on public.tenant_join_requests
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.has_tenant_permission(auth.uid(), tenant_id, 'members.review_join')
    or public.is_platform_admin(auth.uid())
  );
