alter table public.gym_announcements add column visible_until timestamptz, add column hidden_at timestamptz;
update public.gym_announcements set visible_until = created_at + interval '7 days' where visible_until is null;
alter table public.gym_announcements alter column visible_until set not null, alter column visible_until set default (now() + interval '7 days');

create or replace function public.can_manage_announcements(_tenant uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.tenant_members x where x.user_id = auth.uid() and x.tenant_id = _tenant and x.role = 'admin' and x.status = 'active');
$$;
revoke all on function public.can_manage_announcements(uuid) from public, anon;
grant execute on function public.can_manage_announcements(uuid) to authenticated, service_role;

-- Last day (Europe/Madrid) an announcement is shown -> instant it stops showing.
create or replace function public.announcement_until(_until date) returns timestamptz
language plpgsql stable set search_path = public as $$
declare today date := (now() at time zone 'Europe/Madrid')::date; d date := coalesce(_until, today + 7);
begin
  if d < today then raise exception 'La fecha de visibilidad no puede ser anterior a hoy'; end if;
  if d > today + 60 then raise exception 'Un comunicado puede mostrarse como máximo 60 días'; end if;
  return ((d + 1)::timestamp at time zone 'Europe/Madrid');
end $$;

drop policy "announcements read" on public.gym_announcements;
create policy "announcements read" on public.gym_announcements for select to authenticated
using (public.is_tenant_member(auth.uid(), tenant_id) and ((hidden_at is null and visible_until > now()) or public.can_manage_announcements(tenant_id)));

drop function public.send_announcement(uuid, text, text);
create function public.send_announcement(_tenant uuid, _title text, _body text, _until date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t text := btrim(coalesce(_title,'')); b text := btrim(coalesce(_body,'')); aid uuid; m record; total integer := 0; ready integer := 0; vis timestamptz;
begin
  if uid is null or not public.can_manage_announcements(_tenant) then
    raise exception 'Solo la administración del gimnasio puede enviar comunicados'; end if;
  if char_length(t) < 3 or char_length(t) > 60 then raise exception 'El título debe tener entre 3 y 60 caracteres'; end if;
  if char_length(b) < 5 or char_length(b) > 240 then raise exception 'El mensaje debe tener entre 5 y 240 caracteres'; end if;
  vis := public.announcement_until(_until);
  perform 1 from public.tenants where id = _tenant for update;
  if exists (select 1 from public.gym_announcements a where a.tenant_id = _tenant and a.created_at > now() - interval '30 seconds') then
    raise exception 'Acabas de enviar un comunicado. Espera unos segundos antes de enviar otro'; end if;
  insert into public.gym_announcements (tenant_id, title, body, created_by, author_name, visible_until)
  values (_tenant, t, b, uid, (select p.full_name from public.profiles p where p.id = uid), vis) returning id into aid;
  for m in select x.user_id from public.tenant_members x where x.tenant_id = _tenant and x.status = 'active' and x.user_id <> uid loop
    total := total + 1;
    if exists (select 1 from public.push_subscriptions s where s.user_id = m.user_id)
       and not exists (select 1 from public.notification_prefs p where p.user_id = m.user_id and 'announcement' = any(p.disabled)) then ready := ready + 1; end if;
    perform public.enqueue_notification(m.user_id, _tenant, 'announcement', t, b, '/dashboard', 'announcement:' || aid);
  end loop;
  update public.gym_announcements set audience = total, reachable = ready where id = aid;
  return jsonb_build_object('id', aid, 'audience', total, 'reachable', ready);
end $$;
revoke all on function public.send_announcement(uuid, text, text, date) from public, anon;
grant execute on function public.send_announcement(uuid, text, text, date) to authenticated, service_role;

create function public.set_announcement_visibility(_id uuid, _hidden boolean, _until date default null) returns void
language plpgsql security definer set search_path = public as $$
declare a public.gym_announcements; vis timestamptz;
begin
  select * into a from public.gym_announcements where id = _id for update;
  if not found or auth.uid() is null or not public.can_manage_announcements(a.tenant_id) then
    raise exception 'Solo la administración del gimnasio puede cambiar un comunicado'; end if;
  vis := case when _until is null then a.visible_until else public.announcement_until(_until) end;
  if not coalesce(_hidden, false) and vis <= now() then
    raise exception 'Este comunicado ya ha caducado. Elige una nueva fecha para volver a mostrarlo'; end if;
  update public.gym_announcements
  set hidden_at = case when coalesce(_hidden, false) then coalesce(hidden_at, now()) else null end, visible_until = vis
  where id = _id;
end $$;
revoke all on function public.set_announcement_visibility(uuid, boolean, date) from public, anon;
grant execute on function public.set_announcement_visibility(uuid, boolean, date) to authenticated, service_role;