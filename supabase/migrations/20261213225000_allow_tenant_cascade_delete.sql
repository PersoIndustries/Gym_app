-- Al borrar un tenant (consola), ON DELETE CASCADE limpia tenant_members.
-- El guard de «último admin» no debe abortar ese cascada: solo aplica si el box sigue existiendo.
create or replace function public.guard_member_admin_change() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and old.user_id = auth.uid()
     and (new.role is distinct from old.role or new.status is distinct from old.status)
     and not public.is_platform_admin(auth.uid()) then
    raise exception 'No puedes cambiar tu propio rol o estado';
  end if;
  if (tg_op = 'DELETE' and old.role = 'admin')
     or (tg_op = 'UPDATE' and old.role = 'admin' and (new.role <> 'admin' or new.status <> 'active')) then
    -- Parent already gone ⇒ cascade from tenants delete; allow removing the last admin.
    if exists (select 1 from public.tenants t where t.id = old.tenant_id)
       and not exists (
         select 1 from public.tenant_members m
         where m.tenant_id = old.tenant_id
           and m.role = 'admin'
           and m.status = 'active'
           and m.id <> old.id
       ) then
      raise exception 'El box debe conservar al menos un admin activo';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;
