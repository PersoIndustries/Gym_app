alter table public.community_events add column if not exists allowed_plan_ids uuid[] not null default '{}';

create or replace function public.require_participation_membership()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare p public.membership_plans; m public.user_memberships; s timestamp; e timestamp; acts uuid[]; weekly int; used int; any_m boolean:=false; why text:=null; ev public.community_events;
begin
 if tg_table_name='class_enrollments' then
  if new.intent='not_going' or new.status not in ('booked','waitlist') then return new; end if;
  select starts_at at time zone 'Europe/Madrid',ends_at at time zone 'Europe/Madrid',array_remove(array[activity_type_id],null) into s,e,acts from public.classes where id=new.class_id and tenant_id=new.tenant_id;
 elsif tg_table_name='event_participants' then
  if new.intent='not_going' then return new; end if;
  select * into ev from public.community_events where id=new.event_id;
  if not found then raise exception 'Evento no encontrado'; end if;
  perform 1 from public.tenant_members where user_id=new.user_id and tenant_id=new.tenant_id;
  if not found then raise exception 'Socio de otro gimnasio'; end if;
  if ev.scope='community' or cardinality(ev.allowed_plan_ids)=0 then return new; end if;
  if exists(select 1 from public.user_memberships um where um.tenant_id=new.tenant_id and um.user_id=new.user_id and um.status='active' and um.plan_id=any(ev.allowed_plan_ids) and um.starts_on<=(ev.ends_at at time zone 'Europe/Madrid')::date and (um.ends_on is null or um.ends_on>=(ev.starts_at at time zone 'Europe/Madrid')::date)) then return new; end if;
  raise exception 'Este evento es solo para socios con determinadas cuotas';
 else
  if new.status in ('cancelled','inactive','rejected') then return new; end if;
  s:=new.starts_at at time zone 'Europe/Madrid'; e:=new.ends_at at time zone 'Europe/Madrid';
 end if;
 perform 1 from public.tenant_members where user_id=new.user_id and tenant_id=new.tenant_id for update;
 if not found then raise exception 'Socio de otro gimnasio'; end if;
 for m in select um.* from public.user_memberships um where um.tenant_id=new.tenant_id and um.user_id=new.user_id and um.status='active' and um.starts_on<=s::date and (um.ends_on is null or um.ends_on>=e::date) order by um.starts_on desc,um.created_at desc for update loop
  any_m:=true;
  select * into p from public.membership_plans where id=m.plan_id and tenant_id=m.tenant_id for share;
  if tg_table_name='facility_reservations' then
   if not p.facility_booking_enabled then why:=coalesce(why,'Tus cuotas permiten acceso, pero no reservar instalaciones'); continue; end if;
   if s::date<>e::date or not exists(select 1 from jsonb_array_elements(p.facility_windows) w where (w->>'weekday')::int=extract(dow from s)::int and s::time>=(w->>'from')::time and e::time<=(w->>'to')::time) then why:='Fuera de la franja de instalaciones de tus cuotas'; continue; end if;
   return new;
  end if;
  if not p.classes_enabled then why:=coalesce(why,'Tus cuotas no permiten participar en clases ni actividades'); continue; end if;
  if not extract(dow from s)::int=any(p.allowed_weekdays) then why:='Tus cuotas no incluyen este día'; continue; end if;
  if cardinality(p.allowed_activity_type_ids)>0 and (cardinality(acts)=0 or not acts<@p.allowed_activity_type_ids) then why:='Tus cuotas no incluyen esta actividad'; continue; end if;
  if tg_table_name='class_enrollments' then
   if p.weekly_class_limit is not null then
    select count(*) into weekly from public.class_enrollments ce join public.classes c on c.id=ce.class_id where ce.user_id=new.user_id and ce.tenant_id=new.tenant_id and ce.status in ('booked','waitlist') and ce.intent<>'not_going' and c.status<>'cancelled' and c.id<>new.class_id and date_trunc('week',c.starts_at at time zone 'Europe/Madrid')=date_trunc('week',s)
     and extract(dow from c.starts_at at time zone 'Europe/Madrid')::int=any(p.allowed_weekdays) and (cardinality(p.allowed_activity_type_ids)=0 or c.activity_type_id=any(p.allowed_activity_type_ids));
    if weekly>=p.weekly_class_limit then why:='Has alcanzado el límite semanal de clases'; continue; end if;
   end if;
   if p.trial_class_limit is not null then
    select count(*) into used from public.class_enrollments ce join public.classes c on c.id=ce.class_id where ce.user_id=new.user_id and ce.tenant_id=new.tenant_id and ce.status in ('booked','waitlist') and ce.intent<>'not_going' and c.status<>'cancelled' and c.id<>new.class_id and (c.starts_at at time zone 'Europe/Madrid')::date>=m.starts_on and (m.ends_on is null or (c.starts_at at time zone 'Europe/Madrid')::date<=m.ends_on)
     and (cardinality(p.allowed_activity_type_ids)=0 or c.activity_type_id=any(p.allowed_activity_type_ids));
    if used>=p.trial_class_limit then why:='Has agotado las clases de prueba de tu cuota'; continue; end if;
   end if;
  end if;
  return new;
 end loop;
 if not any_m then raise exception 'Sin cuota activa: solicita una cuota al gimnasio'; end if;
 raise exception '%', coalesce(why,'Tus cuotas no permiten esta reserva');
end $function$;
revoke all on function public.require_participation_membership() from public,anon,authenticated;