create or replace function public.notify_class(_class uuid, _message text)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare c public.classes; e record; n integer := 0;
  msg text := trim(regexp_replace(coalesce(_message, ''), '\s+', ' ', 'g'));
  stamp text := to_char(clock_timestamp(), 'YYYYMMDDHH24MISS');
begin
  if auth.uid() is null or not (public.can_manage_class(_class, 'wod') or public.can_manage_class(_class, 'edit')) then
    raise exception 'No tienes permiso para avisar de esta clase';
  end if;
  select * into c from public.classes where id = _class;
  if c.status = 'cancelled' or c.ends_at <= now() then raise exception 'La clase ya no admite avisos'; end if;
  if char_length(msg) < 5 or char_length(msg) > 200 then raise exception 'El mensaje debe tener entre 5 y 200 caracteres'; end if;
  if exists (select 1 from public.notifications where kind = 'class_notice' and url = '/class/' || _class and created_at > now() - interval '30 seconds') then
    raise exception 'Espera unos segundos antes de enviar otro aviso';
  end if;
  for e in select user_id from public.class_enrollments where class_id = _class and status in ('booked','waitlist') and intent = 'going' loop
    perform public.enqueue_notification(e.user_id, c.tenant_id, 'class_notice',
      'Aviso: ' || c.title || ' (' || to_char(c.starts_at at time zone 'Europe/Madrid', 'DD/MM HH24:MI') || ')',
      msg, '/class/' || c.id, 'cnote:' || c.id || ':' || stamp);
    n := n + 1;
  end loop;
  return n;
end $function$;

revoke all on function public.notify_class(uuid, text) from public, anon;
grant execute on function public.notify_class(uuid, text) to authenticated, service_role;

create or replace function public.notify_class_deleted()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare e record; uid uuid := auth.uid();
  whenlabel text := to_char(old.starts_at at time zone 'Europe/Madrid', 'DD/MM "a las" HH24:MI');
begin
  -- A gym being removed takes its classes with it: nothing to check or announce.
  if not exists (select 1 from public.tenants t where t.id = old.tenant_id) then return old; end if;
  if uid is not null and not public.has_tenant_permission(uid, old.tenant_id, 'classes.create_delete') then
    raise exception 'No tienes permiso para eliminar clases';
  end if;
  delete from public.notifications where tenant_id = old.tenant_id and url like '/class/' || old.id || '%';
  if uid is not null and old.status <> 'cancelled' and old.starts_at > now() then
    for e in select user_id from public.class_enrollments where class_id = old.id and status in ('booked','waitlist') and intent = 'going' loop
      perform public.enqueue_notification(e.user_id, old.tenant_id, 'class_cancelled', 'Clase eliminada',
        old.title || ' del ' || whenlabel || ' se ha eliminado del calendario.', '/calendar', 'del:' || old.id);
    end loop;
    if old.coach_id is not null and old.coach_id <> uid then
      perform public.enqueue_notification(old.coach_id, old.tenant_id, 'class_cancelled', 'Tu clase se ha eliminado',
        'La clase que impartes, ' || old.title || ' del ' || whenlabel || ', se ha eliminado del calendario.', '/calendar', 'delc:' || old.id);
    end if;
  end if;
  return old;
end $function$;

revoke all on function public.notify_class_deleted() from public, anon, authenticated;

drop trigger if exists classes_notify_deleted on public.classes;
create trigger classes_notify_deleted before delete on public.classes
for each row execute function public.notify_class_deleted();