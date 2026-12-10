-- Permisos granulares de gestión del box (espejo de src/lib/access/permissions.ts).
-- coach_permissions null = COACH_DEFAULT (ya no "cualquier permiso").

create or replace function public.validate_custom_role() returns trigger
language plpgsql set search_path = public as $$
begin
  if length(trim(new.name)) = 0 or length(new.name) > 40 then raise exception 'Nombre de rol no válido'; end if;
  if exists (
    select 1 from unnest(new.permissions) p where p not in (
      'classes.manage','classes.create_delete','classes.edit_any','classes.edit_own','classes.assign_coach','classes.cancel','class_templates.manage',
      'wod.manage_any','wod.manage_own','exercises.manage','levels.manage',
      'attendance.manage','attendance.manage_any','attendance.manage_own','attendance.add_participant',
      'members.view','members.view_health','members.view_metrics','members.manage_quotas','members.manage_access','members.manage_roles','members.review_join',
      'events.manage','events.approve','announcements.send',
      'plans.manage','invites.manage','brand.manage','activities.manage','closures.manage','settings.manage','roles.manage',
      'rooms.view','rooms.manage','facilities.manage','facilities.approve'
    )
  ) then
    raise exception 'Permiso desconocido';
  end if;
  return new;
end $$;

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
                or ('classes.manage' = any (r.permissions) and (_perm like 'classes.%' or _perm like 'wod.%' or _perm in ('exercises.manage','levels.manage')))
                or ('attendance.manage' = any (r.permissions) and _perm like 'attendance.%')
              )
            )
            or (
              m.custom_role_id is null
              and (
                _perm = any (coalesce(s.coach_permissions, d.keys))
                or ('classes.manage' = any (coalesce(s.coach_permissions, d.keys)) and (_perm like 'classes.%' or _perm like 'wod.%' or _perm in ('exercises.manage','levels.manage')))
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

-- Políticas: admin-only → permiso granular (admin sigue pasando por has_tenant_permission).

drop policy if exists "plans write" on public.membership_plans;
create policy "plans write" on public.membership_plans for all to authenticated
  using (public.has_tenant_permission(auth.uid(), tenant_id, 'plans.manage') or public.is_platform_admin(auth.uid()))
  with check (public.has_tenant_permission(auth.uid(), tenant_id, 'plans.manage') or public.is_platform_admin(auth.uid()));

drop policy if exists "invites admin" on public.tenant_invites;
create policy "invites admin" on public.tenant_invites for all to authenticated
  using (public.has_tenant_permission(auth.uid(), tenant_id, 'invites.manage') or public.is_platform_admin(auth.uid()))
  with check (public.has_tenant_permission(auth.uid(), tenant_id, 'invites.manage') or public.is_platform_admin(auth.uid()));

drop policy if exists "activity write" on public.activity_types;
create policy "activity write" on public.activity_types for all to authenticated
  using (
    public.has_tenant_permission(auth.uid(), tenant_id, 'activities.manage')
    or public.has_tenant_permission(auth.uid(), tenant_id, 'rooms.manage')
    or public.is_platform_admin(auth.uid())
  )
  with check (
    public.has_tenant_permission(auth.uid(), tenant_id, 'activities.manage')
    or public.has_tenant_permission(auth.uid(), tenant_id, 'rooms.manage')
    or public.is_platform_admin(auth.uid())
  );

drop policy if exists "facilities write" on public.facilities;
create policy "facilities write" on public.facilities for all to authenticated
  using (
    public.has_tenant_permission(auth.uid(), tenant_id, 'facilities.manage')
    or public.has_tenant_permission(auth.uid(), tenant_id, 'rooms.manage')
    or public.is_platform_admin(auth.uid())
  )
  with check (
    public.has_tenant_permission(auth.uid(), tenant_id, 'facilities.manage')
    or public.has_tenant_permission(auth.uid(), tenant_id, 'rooms.manage')
    or public.is_platform_admin(auth.uid())
  );

drop policy if exists "memberships admin" on public.user_memberships;
create policy "memberships admin" on public.user_memberships for all to authenticated
  using (public.has_tenant_permission(auth.uid(), tenant_id, 'members.manage_quotas') or public.is_platform_admin(auth.uid()))
  with check (public.has_tenant_permission(auth.uid(), tenant_id, 'members.manage_quotas') or public.is_platform_admin(auth.uid()));

drop policy if exists "members admin manage" on public.tenant_members;
create policy "members admin manage" on public.tenant_members for all to authenticated
  using (
    public.has_tenant_permission(auth.uid(), tenant_id, 'members.manage_roles')
    or public.has_tenant_permission(auth.uid(), tenant_id, 'members.manage_access')
    or public.is_platform_admin(auth.uid())
  )
  with check (
    public.has_tenant_permission(auth.uid(), tenant_id, 'members.manage_roles')
    or public.has_tenant_permission(auth.uid(), tenant_id, 'members.manage_access')
    or public.is_platform_admin(auth.uid())
  );

drop policy if exists "tenants admin write" on public.tenants;
create policy "tenants admin write" on public.tenants for update to authenticated
  using (public.has_tenant_permission(auth.uid(), id, 'brand.manage') or public.is_platform_admin(auth.uid()));

drop policy if exists "settings write" on public.tenant_settings;
create policy "settings write" on public.tenant_settings for all to authenticated
  using (
    public.has_tenant_permission(auth.uid(), tenant_id, 'settings.manage')
    or public.has_tenant_permission(auth.uid(), tenant_id, 'brand.manage')
    or public.has_tenant_permission(auth.uid(), tenant_id, 'roles.manage')
    or public.is_platform_admin(auth.uid())
  )
  with check (
    public.has_tenant_permission(auth.uid(), tenant_id, 'settings.manage')
    or public.has_tenant_permission(auth.uid(), tenant_id, 'brand.manage')
    or public.has_tenant_permission(auth.uid(), tenant_id, 'roles.manage')
    or public.is_platform_admin(auth.uid())
  );

drop policy if exists "templates write" on public.class_templates;
create policy "templates write" on public.class_templates for all to authenticated
  using (public.has_tenant_permission(auth.uid(), tenant_id, 'class_templates.manage') or public.is_platform_admin(auth.uid()))
  with check (public.has_tenant_permission(auth.uid(), tenant_id, 'class_templates.manage') or public.is_platform_admin(auth.uid()));

drop policy if exists "events staff" on public.gym_events;
create policy "events staff" on public.gym_events for all to authenticated
  using (public.has_tenant_permission(auth.uid(), tenant_id, 'closures.manage') or public.is_platform_admin(auth.uid()))
  with check (public.has_tenant_permission(auth.uid(), tenant_id, 'closures.manage') or public.is_platform_admin(auth.uid()));

drop policy if exists "levels write" on public.tenant_levels;
create policy "levels write" on public.tenant_levels for all to authenticated
  using (public.has_tenant_permission(auth.uid(), tenant_id, 'levels.manage') or public.is_platform_admin(auth.uid()))
  with check (public.has_tenant_permission(auth.uid(), tenant_id, 'levels.manage') or public.is_platform_admin(auth.uid()));

drop policy if exists "admin manage custom roles" on public.tenant_custom_roles;
create policy "admin manage custom roles" on public.tenant_custom_roles for all to authenticated
  using (public.has_tenant_permission(auth.uid(), tenant_id, 'roles.manage') or public.is_platform_admin(auth.uid()))
  with check (public.has_tenant_permission(auth.uid(), tenant_id, 'roles.manage') or public.is_platform_admin(auth.uid()));

drop policy if exists "gym logo upload" on storage.objects;
create policy "gym logo upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'gym-logos' and (
    case
      when (storage.foldername(name))[1] = 'draft' then (storage.foldername(name))[2] = auth.uid()::text
      when (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$' then public.has_tenant_permission(auth.uid(), ((storage.foldername(name))[1])::uuid, 'brand.manage')
      else false
    end
  )
);
drop policy if exists "gym logo delete" on storage.objects;
create policy "gym logo delete" on storage.objects for delete to authenticated using (
  bucket_id = 'gym-logos' and (
    case
      when (storage.foldername(name))[1] = 'draft' then (storage.foldername(name))[2] = auth.uid()::text
      when (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$' then public.has_tenant_permission(auth.uid(), ((storage.foldername(name))[1])::uuid, 'brand.manage')
      else false
    end
  )
);

-- RPCs

create or replace function public.send_announcement(_tenant uuid, _title text, _body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); t text := btrim(coalesce(_title,'')); b text := btrim(coalesce(_body,'')); aid uuid; m record; total integer := 0; ready integer := 0;
begin
  if uid is null or not public.has_tenant_permission(uid, _tenant, 'announcements.send') then
    raise exception 'Solo quien tenga permiso de comunicados puede enviar avisos';
  end if;
  if char_length(t) < 3 or char_length(t) > 60 then raise exception 'El título debe tener entre 3 y 60 caracteres'; end if;
  if char_length(b) < 5 or char_length(b) > 240 then raise exception 'El mensaje debe tener entre 5 y 240 caracteres'; end if;
  perform 1 from public.tenants where id = _tenant for update;
  if exists (select 1 from public.gym_announcements a where a.tenant_id = _tenant and a.created_at > now() - interval '30 seconds') then
    raise exception 'Acabas de enviar un comunicado. Espera unos segundos antes de enviar otro';
  end if;
  insert into public.gym_announcements (tenant_id, title, body, created_by, author_name)
  values (_tenant, t, b, uid, (select p.full_name from public.profiles p where p.id = uid)) returning id into aid;
  for m in select x.user_id from public.tenant_members x where x.tenant_id = _tenant and x.status = 'active' and x.user_id <> uid loop
    total := total + 1;
    if exists (select 1 from public.push_subscriptions s where s.user_id = m.user_id)
       and not exists (select 1 from public.notification_prefs p where p.user_id = m.user_id and 'announcement' = any(p.disabled)) then ready := ready + 1; end if;
    perform public.enqueue_notification(m.user_id, _tenant, 'announcement', t, b, '/dashboard', 'announcement:' || aid);
  end loop;
  update public.gym_announcements set audience = total, reachable = ready where id = aid;
  return jsonb_build_object('id', aid, 'audience', total, 'reachable', ready);
end $$;

create or replace function public.review_join_request(_id uuid, _approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r public.tenant_join_requests;
begin
  select * into r from public.tenant_join_requests where id = _id for update;
  if not found or not (public.has_tenant_permission(auth.uid(), r.tenant_id, 'members.review_join') or public.is_platform_admin(auth.uid())) then
    raise exception 'No autorizado';
  end if;
  if r.status <> 'pending' then raise exception 'Solicitud ya revisada'; end if;
  update public.tenant_join_requests set status = case when _approve then 'approved' else 'rejected' end where id = _id;
  if _approve then
    insert into public.tenant_members(tenant_id, user_id, role) values (r.tenant_id, r.user_id, r.role)
      on conflict (tenant_id, user_id) do nothing;
    perform public.assign_invite_membership(r.invite_id, r.user_id);
  end if;
end $$;

create or replace function public.change_facility_reservation(_reservation uuid, _status text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.facility_reservations;
begin
  select * into r from public.facility_reservations where id = _reservation;
  if not found or not public.is_tenant_member(auth.uid(), r.tenant_id) then raise exception 'No autorizado'; end if;
  if _status = 'cancelled' then
    if r.user_id <> auth.uid()
       and not public.has_tenant_permission(auth.uid(), r.tenant_id, 'facilities.approve')
       and not public.has_tenant_permission(auth.uid(), r.tenant_id, 'facilities.manage') then
      raise exception 'No autorizado';
    end if;
  else
    if _status not in ('booked', 'rejected') or r.status <> 'pending'
       or not public.has_tenant_permission(auth.uid(), r.tenant_id, 'facilities.approve') then
      raise exception 'No autorizado';
    end if;
  end if;
  update public.facility_reservations set status = _status where id = r.id;
end $$;

create or replace function public.can_read_health_notes(_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    auth.uid() = _user
    or exists (
      select 1
      from public.tenant_members them
      where them.user_id = _user
        and public.has_tenant_permission(auth.uid(), them.tenant_id, 'members.view_health')
    )
  );
$$;

create or replace function public.validate_event() returns trigger
language plpgsql security definer set search_path = public as $$
declare _approver boolean;
begin
  if new.tenant_id is null and new.origin = 'gym' then new.origin := 'external'; end if;
  if new.scope not in ('box', 'community')
     or new.kind not in ('competition', 'race', 'meetup', 'seminar', 'social')
     or new.format not in ('individual', 'pairs', 'teams')
     or new.status not in ('published', 'hidden', 'draft', 'pending', 'review', 'rejected')
     or new.origin not in ('official', 'external', 'gym') then
    raise exception 'Evento inválido';
  end if;
  if new.ends_at < new.starts_at then raise exception 'Fechas inválidas'; end if;
  if new.tenant_id is null and new.scope <> 'community' then raise exception 'Un evento interno necesita box'; end if;
  if new.origin <> 'gym' and new.scope <> 'community' then raise exception 'Un evento oficial o externo es para toda la comunidad'; end if;
  if new.origin = 'official' and new.tenant_id is not null then raise exception 'Un evento oficial no pertenece a un gimnasio'; end if;
  if tg_op = 'UPDATE' and new.tenant_id is distinct from old.tenant_id then raise exception 'tenant_id is immutable'; end if;
  if not public.is_platform_admin(auth.uid()) and auth.uid() is not null then
    if tg_op = 'INSERT' then new.featured := false; new.created_by := auth.uid(); else new.featured := old.featured; end if;
    if tg_op = 'UPDATE' and old.origin = 'external' and old.status = 'published' then
      if not public.is_event_owner(old.id) then
        raise exception 'Este evento externo ya está publicado: solo Meowscle o su organizador confirmado puede cambiarlo';
      end if;
      if (to_jsonb(new) - array['title','description','location','url','starts_at','ends_at','updated_at'])
         is distinct from (to_jsonb(old) - array['title','description','location','url','starts_at','ends_at','updated_at']) then
        raise exception 'La autoría no permite cambiar publicación, origen ni condiciones del evento';
      end if;
      return new;
    end if;
    if new.tenant_id is not null then
      _approver := public.has_tenant_permission(auth.uid(), new.tenant_id, 'events.approve');
      if not _approver then
        if tg_op = 'UPDATE' and old.status not in ('pending', 'rejected') then
          raise exception 'Solo quien aprueba eventos puede editar los ya aprobados';
        end if;
        if tg_op = 'UPDATE' and old.created_by is distinct from auth.uid() then raise exception 'No autorizado'; end if;
        new.status := 'pending';
      elsif new.scope = 'community' then
        if new.status in ('published', 'pending', 'review') then
          if tg_op = 'UPDATE' and old.scope = 'community' and old.status = 'published' and old.origin = new.origin then
            new.status := 'published';
          else
            new.status := 'review';
          end if;
        end if;
      elsif new.status = 'review' then
        new.status := 'published';
      end if;
    end if;
  end if;
  if new.status = 'review' and (tg_op = 'INSERT' or old.status <> 'review') then new.review_note := null; end if;
  return new;
end $$;
