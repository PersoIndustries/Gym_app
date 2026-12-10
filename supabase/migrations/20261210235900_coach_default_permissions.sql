-- Permisos por defecto del rol Profesor (coach sin nivel personalizado) por box.
-- null = todos (comportamiento histórico); array = lista efectiva.
alter table public.tenant_settings
  add column if not exists coach_permissions text[];

create or replace function public.has_tenant_permission(_uid uuid, _tenant uuid, _perm text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tenant_members m
    left join public.tenant_custom_roles r on r.id = m.custom_role_id
    left join public.tenant_settings s on s.tenant_id = m.tenant_id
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
                or ('classes.manage' = any (r.permissions) and (_perm like 'classes.%' or _perm like 'wod.%' or _perm = 'exercises.manage'))
                or ('attendance.manage' = any (r.permissions) and _perm like 'attendance.%')
              )
            )
            or (
              m.custom_role_id is null
              and (
                s.coach_permissions is null
                or _perm = any (s.coach_permissions)
                or ('classes.manage' = any (s.coach_permissions) and (_perm like 'classes.%' or _perm like 'wod.%' or _perm = 'exercises.manage'))
                or ('attendance.manage' = any (s.coach_permissions) and _perm like 'attendance.%')
              )
            )
          )
        )
      )
  );
$$;

revoke execute on function public.has_tenant_permission(uuid, uuid, text) from public, anon;
grant execute on function public.has_tenant_permission(uuid, uuid, text) to authenticated;
