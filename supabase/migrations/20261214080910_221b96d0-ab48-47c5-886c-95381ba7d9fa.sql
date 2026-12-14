create or replace function public.notify_join_request() returns trigger
language plpgsql security definer set search_path = public as $$
declare gym text; m record; t uuid;
begin
  if tg_op = 'DELETE' then t := old.tenant_id; else t := new.tenant_id; end if;
  -- One request at a time per gym, so a new request and the review of the last one cannot miss each other.
  perform pg_advisory_xact_lock(hashtextextended('joinreq:' || t::text, 0));

  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.status = 'pending' and new.status <> 'pending') then
    -- The notice stands for "there are requests to review": it is closed only when none is left.
    if not exists (select 1 from public.tenant_join_requests r where r.tenant_id = t and r.status = 'pending') then
      update public.notifications
         set read_at = coalesce(read_at, now()), sent_at = coalesce(sent_at, now())
       where kind = 'join_request' and tenant_id = t and (read_at is null or sent_at is null);
    end if;
  end if;
  if tg_op = 'DELETE' then return null; end if;

  select name into gym from public.tenants where id = t;
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status <> 'pending') then
    for m in
      select tm.user_id from public.tenant_members tm
       where tm.tenant_id = t and tm.status = 'active' and tm.user_id <> new.user_id
         and public.has_tenant_permission(tm.user_id, t, 'members.review_join')
    loop
      -- No name and no repeat: one unread notice per reviewer covers every request that arrives meanwhile.
      if not exists (
        select 1 from public.notifications n
         where n.user_id = m.user_id and n.tenant_id = t and n.kind = 'join_request'
           and n.read_at is null and n.created_at > now() - interval '24 hours'
      ) then
        perform public.enqueue_notification(m.user_id, t, 'join_request', 'Nuevas solicitudes de acceso',
          'Hay solicitudes pendientes de revisar en ' || coalesce(gym, 'tu gimnasio') || '. Entra en Socios para gestionarlas.',
          '/admin/members', 'joinreq:' || t || ':' || extract(epoch from clock_timestamp())::text);
      end if;
    end loop;
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'approved' then
    perform public.enqueue_notification(new.user_id, t, 'join_approved', '¡Bienvenido a ' || coalesce(gym, 'tu gimnasio') || '!',
      'Tu solicitud ha sido aceptada. Ya puedes ver las clases y reservar.',
      '/dashboard', 'joined:' || new.id || ':' || extract(epoch from clock_timestamp())::text);
  end if;
  return null;
end $$;

revoke all on function public.notify_join_request() from public, anon, authenticated;

-- The person who has just asked to join may release the gym's request notice, and nothing else of that gym.
create or replace function public.claim_user_notifications(_user uuid, _limit integer) returns setof public.notifications
language sql security definer set search_path = public as $$
  update public.notifications n set claimed_at = now()
  where n.id in (
    select q.id from public.notifications q
    where (q.user_id = _user
      or exists (
        select 1 from public.tenant_members m
        where m.user_id = _user and m.tenant_id = q.tenant_id and m.status = 'active')
      or (q.kind = 'join_request' and exists (
        select 1 from public.tenant_join_requests r
        where r.user_id = _user and r.tenant_id = q.tenant_id and r.status = 'pending'))
    ) and q.sent_at is null and q.created_at > now() - interval '6 hours'
      and (q.claimed_at is null or q.claimed_at < now() - interval '5 minutes')
    order by q.created_at limit least(greatest(_limit, 1), 200) for update of q skip locked
  ) returning n.*
$$;

revoke execute on function public.claim_user_notifications(uuid, integer) from public, anon, authenticated;
grant execute on function public.claim_user_notifications(uuid, integer) to service_role;