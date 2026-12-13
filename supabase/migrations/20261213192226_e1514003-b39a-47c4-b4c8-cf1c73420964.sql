create or replace function public.notify_join_request() returns trigger
language plpgsql security definer set search_path = public as $$
declare gym text; who text; m record;
begin
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.status = 'pending' and new.status <> 'pending') then
    -- Someone already dealt with it (or it was withdrawn): the other reviewers' notice is no longer pending.
    update public.notifications
       set read_at = coalesce(read_at, now()), sent_at = coalesce(sent_at, now())
     where kind = 'join_request' and tenant_id = old.tenant_id and dedupe_key like 'joinreq:' || old.id || ':%';
  end if;
  if tg_op = 'DELETE' then return null; end if;

  select name into gym from public.tenants where id = new.tenant_id;
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status <> 'pending') then
    select nullif(trim(full_name), '') into who from public.profiles where id = new.user_id;
    for m in
      select tm.user_id from public.tenant_members tm
       where tm.tenant_id = new.tenant_id and tm.status = 'active' and tm.user_id <> new.user_id
         and public.has_tenant_permission(tm.user_id, new.tenant_id, 'members.review_join')
    loop
      perform public.enqueue_notification(m.user_id, new.tenant_id, 'join_request', 'Nueva solicitud de acceso',
        coalesce(who, 'Una persona') || ' quiere unirse a ' || coalesce(gym, 'tu gimnasio') || '. Revisa la solicitud en Socios.',
        '/admin/members', 'joinreq:' || new.id || ':' || extract(epoch from clock_timestamp())::text);
    end loop;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'approved' then
    perform public.enqueue_notification(new.user_id, new.tenant_id, 'join_approved', '¡Bienvenido a ' || coalesce(gym, 'tu gimnasio') || '!',
      'Tu solicitud ha sido aceptada. Ya puedes ver las clases y reservar.',
      '/dashboard', 'joined:' || new.id || ':' || extract(epoch from clock_timestamp())::text);
  end if;
  return null;
end $$;

revoke all on function public.notify_join_request() from public, anon, authenticated;

drop trigger if exists zz_notify_join_request on public.tenant_join_requests;
create trigger zz_notify_join_request
  after insert or update of status or delete on public.tenant_join_requests
  for each row execute function public.notify_join_request();