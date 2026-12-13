-- Creating/deleting classes must be an explicit grant.
-- classes.manage still covers edit/WOD/exercises/levels, but not classes.create_delete.

create or replace function public.has_tenant_permission(_uid uuid, _tenant uuid, _perm text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  with defaults as (
    select array[
      'classes.manage','classes.create_delete','classes.edit_any','classes.edit_own','classes.assign_coach','classes.cancel',
      'wod.manage_any','wod.manage_own','exercises.manage','levels.manage',
      'attendance.manage','attendance.manage_any','attendance.manage_own','attendance.add_participant',
      'members.view','members.view_health','members.view_metrics',
      'events.manage','rooms.view'
    ]::text[] as keys
  )
  select exists (
    select 1
    from public.tenant_members m
    left join public.tenant_custom_roles r on r.id = m.custom_role_id
    left join public.tenant_settings s on s.tenant_id = m.tenant_id
    cross join defaults d
    where m.user_id = _uid
      and m.tenant_id = _tenant
      and m.status = 'active'
      and (
        m.role = 'admin'
        or (
          m.role = 'coach'
          and (
            (
              m.custom_role_id is not null
              and (
                _perm = any (r.permissions)
                or (
                  'classes.manage' = any (r.permissions)
                  and _perm <> 'classes.create_delete'
                  and (_perm like 'classes.%' or _perm like 'wod.%' or _perm in ('exercises.manage','levels.manage'))
                )
                or ('attendance.manage' = any (r.permissions) and _perm like 'attendance.%')
              )
            )
            or (
              m.custom_role_id is null
              and (
                _perm = any (coalesce(s.coach_permissions, d.keys))
                or (
                  'classes.manage' = any (coalesce(s.coach_permissions, d.keys))
                  and _perm <> 'classes.create_delete'
                  and (_perm like 'classes.%' or _perm like 'wod.%' or _perm in ('exercises.manage','levels.manage'))
                )
                or ('attendance.manage' = any (coalesce(s.coach_permissions, d.keys)) and _perm like 'attendance.%')
              )
            )
          )
        )
      )
  );
$$;

revoke execute on function public.has_tenant_permission(uuid, uuid, text) from public, anon;
grant execute on function public.has_tenant_permission(uuid, uuid, text) to authenticated;

-- Split the old FOR ALL write policy so INSERT itself demands create_delete
-- (athletes and coaches without that grant fail even if a restrictive policy is missing).
drop policy if exists "classes write" on public.classes;
create policy "classes insert" on public.classes for insert to authenticated
  with check (public.has_tenant_permission(auth.uid(), tenant_id, 'classes.create_delete'));
create policy "classes update staff" on public.classes for update to authenticated
  using (public.has_tenant_role(auth.uid(), tenant_id, '{coach,admin}'))
  with check (public.has_tenant_role(auth.uid(), tenant_id, '{coach,admin}'));
create policy "classes delete staff" on public.classes for delete to authenticated
  using (public.has_tenant_role(auth.uid(), tenant_id, '{coach,admin}'));
