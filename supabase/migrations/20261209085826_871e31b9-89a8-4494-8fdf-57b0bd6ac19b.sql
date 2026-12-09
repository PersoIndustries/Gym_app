alter table public.event_activities add column question text;
alter table public.event_activity_participants add column answer text;

create or replace function public.validate_event_activity() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare ev public.community_events; l text;
begin
 select * into ev from public.community_events where id=new.event_id;
 if not found then raise exception 'Evento inválido'; end if;
 new.title:=btrim(new.title);
 if new.title='' or length(new.title)>120 then raise exception 'Escribe un título de hasta 120 caracteres'; end if;
 if length(coalesce(new.description,''))>2000 or length(coalesce(new.location,''))>200 then raise exception 'Texto demasiado largo'; end if;
 new.question:=nullif(btrim(new.question),'');
 if length(coalesce(new.question,''))>200 then raise exception 'La pregunta admite hasta 200 caracteres'; end if;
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

create or replace function public.validate_activity_participant() returns trigger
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
 if new.intent<>'going' or not a.allow_partner then new.looking_for_partner:=false; end if;
 if new.intent<>'going' or a.question is null then new.answer:=null; else new.answer:=nullif(btrim(new.answer),''); end if;
 if length(coalesce(new.answer,''))>300 then raise exception 'La respuesta admite hasta 300 caracteres'; end if;
 return new; end; $$;

drop function public.activity_attendees(uuid,uuid);
create function public.activity_attendees(_activity uuid, _tenant uuid)
returns table(user_id uuid, full_name text, avatar_url text, looking_for_partner boolean, note text, answer text)
language sql stable security definer set search_path to 'public' as $$
 select case when p.hide_attendance and ap.user_id<>auth.uid() then null else ap.user_id end,
  case when p.hide_attendance then 'Anónimo' else coalesce(p.full_name,'Atleta') end,
  case when p.hide_attendance then null else p.avatar_url end,
  ap.looking_for_partner,
  case when p.hide_attendance and ap.user_id<>auth.uid() then null else ap.note end,
  case when a.question is null or (p.hide_attendance and ap.user_id<>auth.uid()) then null else ap.answer end
 from public.event_activity_participants ap
 join public.event_activities a on a.id=ap.activity_id
 left join public.profiles p on p.id=ap.user_id
 where ap.activity_id=_activity and ap.tenant_id=_tenant and ap.intent='going'
  and public.has_box_content_access(_tenant)
  and public.can_see_event_activity(a.event_id,a.tenant_id)
  and (a.show_participants or public.can_edit_event_activity(a.id))
 order by ap.created_at $$;

-- Responsables de cada actividad visible. Los nombres no salen del gimnasio:
-- en actividades oficiales solo los ve quien comparte gimnasio con el responsable o gestiona la actividad.
create function public.activity_managers(_event uuid)
returns table(activity_id uuid, full_name text, avatar_url text)
language sql stable security definer set search_path to 'public' as $$
 select a.id, coalesce(p.full_name,'Atleta'), p.avatar_url
 from public.event_activities a
 join public.event_activity_managers m on m.activity_id=a.id
 left join public.profiles p on p.id=m.user_id
 where a.event_id=_event and auth.uid() is not null
  and public.can_see_event_activity(a.event_id,a.tenant_id)
  and (a.tenant_id is not null or m.user_id=auth.uid() or public.can_edit_event_activity(a.id)
   or exists(select 1 from public.tenant_members x join public.tenant_members y on y.tenant_id=x.tenant_id
     where x.user_id=auth.uid() and y.user_id=m.user_id))
 order by 2 $$;

revoke execute on function public.activity_attendees(uuid,uuid) from public, anon;
grant execute on function public.activity_attendees(uuid,uuid) to authenticated, service_role;
revoke execute on function public.activity_managers(uuid) from public, anon;
grant execute on function public.activity_managers(uuid) to authenticated, service_role;