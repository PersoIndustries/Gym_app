alter table public.community_events add column if not exists origin text not null default 'gym';

create or replace function public.validate_event() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare _admin boolean;
begin
 if new.tenant_id is null and new.origin='gym' then new.origin:='external'; end if;
 if new.scope not in ('box','community') or new.kind not in ('competition','race','meetup','seminar','social') or new.format not in ('individual','pairs','teams')
  or new.status not in ('published','hidden','draft','pending','review','rejected') or new.origin not in ('official','external','gym') then raise exception 'Evento inválido'; end if;
 if new.ends_at<new.starts_at then raise exception 'Fechas inválidas'; end if;
 if new.tenant_id is null and new.scope<>'community' then raise exception 'Un evento interno necesita box'; end if;
 if new.origin<>'gym' and new.scope<>'community' then raise exception 'Un evento oficial o externo es para toda la comunidad'; end if;
 if new.origin='official' and new.tenant_id is not null then raise exception 'Un evento oficial no pertenece a un gimnasio'; end if;
 if tg_op='UPDATE' and new.tenant_id is distinct from old.tenant_id then raise exception 'tenant_id is immutable'; end if;
 if not public.is_platform_admin(auth.uid()) and auth.uid() is not null then
  if tg_op='INSERT' then new.featured:=false; new.created_by:=auth.uid(); else new.featured:=old.featured; end if;
  if tg_op='UPDATE' and old.origin='external' and old.status='published' then raise exception 'Este evento externo ya está publicado: solo Meowscle puede cambiarlo'; end if;
  if new.tenant_id is not null then
   _admin := public.has_tenant_role(auth.uid(),new.tenant_id,'{admin}');
   if not _admin then
    if tg_op='UPDATE' and old.status not in ('pending','rejected') then raise exception 'Solo el admin puede editar eventos aprobados'; end if;
    if tg_op='UPDATE' and old.created_by is distinct from auth.uid() then raise exception 'No autorizado'; end if;
    new.status := 'pending';
   elsif new.scope='community' then
    -- Publicar para toda la comunidad exige revisión de la plataforma.
    if new.status in ('published','pending','review') then
     if tg_op='UPDATE' and old.scope='community' and old.status='published' and old.origin=new.origin then new.status:='published';
     else new.status:='review'; end if;
    end if;
   elsif new.status='review' then new.status:='published';
   end if;
  end if;
 end if;
 if new.status='review' and (tg_op='INSERT' or old.status<>'review') then new.review_note:=null; end if;
 return new; end; $function$;

drop policy if exists "events external delete" on public.community_events;
create policy "events external delete" on public.community_events as restrictive for delete to authenticated
 using (public.is_platform_admin(auth.uid()) or not (origin='external' and status='published'));

create or replace function public.event_going_count(_event uuid) returns integer
language sql stable security definer set search_path to 'public' as $$
 select count(distinct ep.user_id)::int
 from public.event_participants ep join public.community_events e on e.id=ep.event_id
 where ep.event_id=_event and ep.intent='going'
  and ((e.scope='community' and e.status='published') or public.has_box_content_access(e.tenant_id) or public.is_platform_staff(auth.uid())) $$;
revoke execute on function public.event_going_count(uuid) from public;
grant execute on function public.event_going_count(uuid) to anon, authenticated, service_role;

create or replace function public.event_attendees(_event uuid, _tenant uuid)
returns table(user_id uuid, full_name text, avatar_url text, intent text, looking_for_partner boolean, category text, note text)
language sql stable security definer set search_path to 'public' as $function$
 select case when p.hide_attendance and ep.user_id<>auth.uid() then null else ep.user_id end,
  case when p.hide_attendance then 'Anónimo' else coalesce(p.full_name,'Atleta') end,
  case when p.hide_attendance then null else p.avatar_url end,
  ep.intent, ep.looking_for_partner, ep.category,
  case when p.hide_attendance and ep.user_id<>auth.uid() then null else ep.note end
 from public.event_participants ep left join public.profiles p on p.id=ep.user_id
 where ep.event_id=_event and ep.tenant_id=_tenant and public.has_box_content_access(_tenant)
 order by ep.created_at $function$;