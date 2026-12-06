create table public.event_activities(
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.community_events(id) on delete cascade,
 tenant_id uuid references public.tenants(id) on delete cascade,
 title text not null,
 description text,
 location text,
 links text[] not null default '{}',
 starts_at timestamptz not null,
 ends_at timestamptz,
 show_participants boolean not null default true,
 created_by uuid,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index event_activities_event_idx on public.event_activities(event_id);
create index event_activities_tenant_idx on public.event_activities(tenant_id);
grant select, insert, update, delete on public.event_activities to authenticated;
grant all on public.event_activities to service_role;
alter table public.event_activities enable row level security;

create table public.event_activity_managers(
 activity_id uuid not null references public.event_activities(id) on delete cascade,
 user_id uuid not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(activity_id,user_id)
);
create index event_activity_managers_user_idx on public.event_activity_managers(user_id);
grant select, insert, delete on public.event_activity_managers to authenticated;
grant all on public.event_activity_managers to service_role;
alter table public.event_activity_managers enable row level security;

create table public.event_activity_participants(
 id uuid primary key default gen_random_uuid(),
 activity_id uuid not null references public.event_activities(id) on delete cascade,
 user_id uuid not null,
 tenant_id uuid not null references public.tenants(id) on delete cascade,
 intent text not null,
 looking_for_partner boolean not null default false,
 note text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(activity_id,user_id)
);
create index event_activity_participants_user_idx on public.event_activity_participants(user_id);
create index event_activity_participants_tenant_idx on public.event_activity_participants(tenant_id);
grant select, insert, update, delete on public.event_activity_participants to authenticated;
grant all on public.event_activity_participants to service_role;
alter table public.event_activity_participants enable row level security;

create trigger set_updated_at before update on public.event_activities for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.event_activity_managers for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.event_activity_participants for each row execute function public.set_updated_at();

-- Dueño del evento: la plataforma, o el gimnasio organizador de un evento propio.
create function public.is_event_owner(_event uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
 select exists(select 1 from public.community_events e where e.id=_event and (
  public.is_platform_admin(auth.uid())
  or (e.origin='gym' and e.tenant_id is not null and public.has_tenant_permission(auth.uid(),e.tenant_id,'events.manage')))) $$;

create function public.can_see_event_activity(_event uuid, _tenant uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
 select exists(select 1 from public.community_events e where e.id=_event and (
   (e.scope='community' and e.status='published') or public.has_box_content_access(e.tenant_id)
   or public.is_platform_staff(auth.uid()) or public.is_event_owner(_event)))
  and (_tenant is null or public.has_box_content_access(_tenant)) $$;

-- Crear, borrar y nombrar encargados.
create function public.can_admin_event_activity(_event uuid, _tenant uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
 select case when _tenant is null then public.is_event_owner(_event)
  else public.has_tenant_permission(auth.uid(),_tenant,'events.manage') end $$;

create function public.can_edit_event_activity(_activity uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
 select exists(select 1 from public.event_activities a where a.id=_activity and (
  public.can_admin_event_activity(a.event_id,a.tenant_id)
  or exists(select 1 from public.event_activity_managers m where m.activity_id=a.id and m.user_id=auth.uid()))) $$;

create policy "activities read" on public.event_activities for select to authenticated
 using ((select public.can_see_event_activity(event_id,tenant_id)));
create policy "activities insert" on public.event_activities for insert to authenticated
 with check ((select public.can_admin_event_activity(event_id,tenant_id)));
create policy "activities update" on public.event_activities for update to authenticated
 using ((select public.can_edit_event_activity(id))) with check ((select public.can_edit_event_activity(id)));
create policy "activities delete" on public.event_activities for delete to authenticated
 using ((select public.can_admin_event_activity(event_id,tenant_id)));

create function public.can_admin_activity_id(_activity uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
 select exists(select 1 from public.event_activities a where a.id=_activity and public.can_admin_event_activity(a.event_id,a.tenant_id)) $$;

create policy "managers read" on public.event_activity_managers for select to authenticated
 using (user_id=(select auth.uid()) or (select public.can_admin_activity_id(activity_id)));
create policy "managers insert" on public.event_activity_managers for insert to authenticated
 with check ((select public.can_admin_activity_id(activity_id)));
create policy "managers delete" on public.event_activity_managers for delete to authenticated
 using ((select public.can_admin_activity_id(activity_id)));

create policy "activity answers own" on public.event_activity_participants for all to authenticated
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create function public.validate_event_activity() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare ev public.community_events; l text;
begin
 select * into ev from public.community_events where id=new.event_id;
 if not found then raise exception 'Evento inválido'; end if;
 new.title:=btrim(new.title);
 if new.title='' or length(new.title)>120 then raise exception 'Escribe un título de hasta 120 caracteres'; end if;
 if length(coalesce(new.description,''))>2000 or length(coalesce(new.location,''))>200 then raise exception 'Texto demasiado largo'; end if;
 if new.ends_at is not null and new.ends_at<new.starts_at then raise exception 'Fechas inválidas'; end if;
 if coalesce(array_length(new.links,1),0)>5 then raise exception 'Máximo 5 enlaces'; end if;
 foreach l in array new.links loop
  if l !~ '^https://[^\s]+$' or length(l)>500 then raise exception 'Los enlaces deben empezar por https://'; end if;
 end loop;
 if tg_op='INSERT' then
  if auth.uid() is not null then new.created_by:=auth.uid(); end if;
  if new.tenant_id is not null and not (ev.scope='community' and ev.status='published') then
   raise exception 'Las actividades de gimnasio solo se añaden a eventos publicados para toda la comunidad'; end if;
 elsif new.event_id<>old.event_id or new.tenant_id is distinct from old.tenant_id or new.created_by is distinct from old.created_by then
  raise exception 'inmutable';
 end if;
 return new; end; $$;
create trigger validate_event_activity before insert or update on public.event_activities for each row execute function public.validate_event_activity();

create function public.validate_activity_manager() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare a public.event_activities; ev public.community_events; _gym uuid;
begin
 select * into a from public.event_activities where id=new.activity_id;
 if not found then raise exception 'Actividad inválida'; end if;
 select * into ev from public.community_events where id=a.event_id;
 _gym:=coalesce(a.tenant_id,ev.tenant_id);
 if _gym is not null then
  if not public.is_tenant_member(new.user_id,_gym) then raise exception 'La persona encargada debe ser del gimnasio'; end if;
 elsif not exists(select 1 from public.event_participants p where p.event_id=a.event_id and p.user_id=new.user_id and p.intent='going') then
  raise exception 'La persona encargada debe ir al evento';
 end if;
 return new; end; $$;
create trigger validate_activity_manager before insert on public.event_activity_managers for each row execute function public.validate_activity_manager();

create function public.validate_activity_participant() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare a public.event_activities;
begin
 select * into a from public.event_activities where id=new.activity_id;
 if not found or new.intent not in ('going','not_going') then raise exception 'Actividad inválida'; end if;
 if tg_op='UPDATE' and (new.activity_id<>old.activity_id or new.user_id<>old.user_id or new.tenant_id<>old.tenant_id) then raise exception 'inmutable'; end if;
 if a.tenant_id is not null and a.tenant_id<>new.tenant_id then raise exception 'Actividad de otro gimnasio'; end if;
 if not public.is_tenant_member(new.user_id,new.tenant_id) or public.is_member_suspended(new.user_id,new.tenant_id) then raise exception 'No puedes apuntarte desde este gimnasio'; end if;
 if not exists(select 1 from public.event_participants p where p.event_id=a.event_id and p.user_id=new.user_id and p.tenant_id=new.tenant_id and p.intent='going') then
  raise exception 'Marca «Voy» en el evento para responder a sus actividades'; end if;
 if length(coalesce(new.note,''))>200 then raise exception 'Nota demasiado larga'; end if;
 if new.intent<>'going' then new.looking_for_partner:=false; end if;
 return new; end; $$;
create trigger validate_activity_participant before insert or update on public.event_activity_participants for each row execute function public.validate_activity_participant();

-- Quien deja de ir al evento pierde sus respuestas a las actividades.
create function public.clear_activity_answers() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
 if tg_op='DELETE' or new.intent<>'going' then
  delete from public.event_activity_participants ap using public.event_activities a
   where a.id=ap.activity_id and a.event_id=old.event_id and ap.user_id=old.user_id and ap.tenant_id=old.tenant_id;
 end if;
 return null; end; $$;
create trigger clear_activity_answers after update or delete on public.event_participants for each row execute function public.clear_activity_answers();

-- Recuento y permisos por actividad visible.
create function public.event_activity_info(_event uuid)
returns table(activity_id uuid, going integer, can_edit boolean, can_admin boolean)
language sql stable security definer set search_path to 'public' as $$
 select a.id, (select count(*)::int from public.event_activity_participants p where p.activity_id=a.id and p.intent='going'),
  public.can_edit_event_activity(a.id), public.can_admin_event_activity(a.event_id,a.tenant_id)
 from public.event_activities a
 where a.event_id=_event and public.can_see_event_activity(a.event_id,a.tenant_id) $$;

create function public.event_activity_rights(_event uuid, _tenant uuid)
returns table(official boolean, gym boolean)
language sql stable security definer set search_path to 'public' as $$
 select public.is_event_owner(_event),
  _tenant is not null and public.has_tenant_permission(auth.uid(),_tenant,'events.manage')
   and exists(select 1 from public.community_events e where e.id=_event and e.scope='community' and e.status='published') $$;

-- Lista con nombres: solo entre socios del mismo gimnasio, respetando la privacidad.
create function public.activity_attendees(_activity uuid, _tenant uuid)
returns table(user_id uuid, full_name text, avatar_url text, looking_for_partner boolean, note text)
language sql stable security definer set search_path to 'public' as $$
 select case when p.hide_attendance and ap.user_id<>auth.uid() then null else ap.user_id end,
  case when p.hide_attendance then 'Anónimo' else coalesce(p.full_name,'Atleta') end,
  case when p.hide_attendance then null else p.avatar_url end,
  ap.looking_for_partner,
  case when p.hide_attendance and ap.user_id<>auth.uid() then null else ap.note end
 from public.event_activity_participants ap
 join public.event_activities a on a.id=ap.activity_id
 left join public.profiles p on p.id=ap.user_id
 where ap.activity_id=_activity and ap.tenant_id=_tenant and ap.intent='going'
  and public.has_box_content_access(_tenant)
  and public.can_see_event_activity(a.event_id,a.tenant_id)
  and (a.show_participants or public.can_edit_event_activity(a.id))
 order by ap.created_at $$;

-- El dueño del evento ve de las actividades de gimnasios solo gimnasio, título y horario.
create function public.event_gym_activities(_event uuid)
returns table(gym text, title text, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path to 'public' as $$
 select t.name, a.title, a.starts_at, a.ends_at
 from public.event_activities a join public.tenants t on t.id=a.tenant_id
 where a.event_id=_event and public.is_event_owner(_event)
 order by a.starts_at $$;

create function public.activity_manager_options(_activity uuid)
returns table(user_id uuid, full_name text, is_manager boolean)
language sql stable security definer set search_path to 'public' as $$
 with a as (select x.id, x.event_id, coalesce(x.tenant_id,e.tenant_id) gym
  from public.event_activities x join public.community_events e on e.id=x.event_id
  where x.id=_activity and public.can_admin_event_activity(x.event_id,x.tenant_id)),
 people as (
  select m.user_id from a join public.tenant_members m on m.tenant_id=a.gym and m.status='active'
  union
  select p.user_id from a join public.event_participants p on p.event_id=a.event_id and p.intent='going' where a.gym is null)
 select pe.user_id, coalesce(pr.full_name,'Atleta'),
  exists(select 1 from public.event_activity_managers m where m.activity_id=_activity and m.user_id=pe.user_id)
 from people pe left join public.profiles pr on pr.id=pe.user_id
 order by 2 $$;

do $$ declare f text; begin
 foreach f in array array['is_event_owner(uuid)','can_see_event_activity(uuid,uuid)','can_admin_event_activity(uuid,uuid)','can_edit_event_activity(uuid)','can_admin_activity_id(uuid)','event_activity_info(uuid)','event_activity_rights(uuid,uuid)','activity_attendees(uuid,uuid)','event_gym_activities(uuid)','activity_manager_options(uuid)'] loop
  execute format('revoke execute on function public.%s from public, anon',f);
  execute format('grant execute on function public.%s to authenticated, service_role',f);
 end loop;
 foreach f in array array['validate_event_activity()','validate_activity_manager()','validate_activity_participant()','clear_activity_answers()'] loop
  execute format('revoke execute on function public.%s from public, anon, authenticated',f);
 end loop;
end $$;