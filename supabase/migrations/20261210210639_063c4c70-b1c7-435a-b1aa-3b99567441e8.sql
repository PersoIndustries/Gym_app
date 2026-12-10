alter table public.membership_plans add column if not exists monthly_class_limit integer;

create or replace function public.validate_plan_windows()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare w jsonb;
begin
 if new.price_cents<0 or (new.weekly_class_limit is not null and new.weekly_class_limit<0) or (new.monthly_class_limit is not null and new.monthly_class_limit<0) or (new.trial_class_limit is not null and new.trial_class_limit<0) then raise exception 'Precio y límites deben ser cero o positivos'; end if;
 if exists(select 1 from unnest(new.allowed_weekdays) d where d not between 0 and 6) then raise exception 'Día inválido'; end if;
 if jsonb_typeof(new.facility_windows)<>'array' then raise exception 'Franjas inválidas'; end if;
 for w in select value from jsonb_array_elements(new.facility_windows) loop
 if (w->>'weekday') is null or not ((w->>'weekday')::int between 0 and 6) or (w->>'from') is null or (w->>'to') is null or (w->>'from')::time >= (w->>'to')::time then raise exception 'Franja inválida'; end if;
 end loop;
 if exists(select 1 from unnest(new.allowed_activity_type_ids) a where not exists(select 1 from public.activity_types t where t.id=a and t.tenant_id=new.tenant_id)) then raise exception 'Actividad de otro box'; end if;
 return new;
end; $function$;

create or replace function public.require_participation_membership()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare p public.membership_plans; m public.user_memberships; s timestamp; e timestamp; acts uuid[]; weekly int; monthly int; used int; any_m boolean:=false; why text:=null; ev public.community_events;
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
   -- Tope por mes natural (Europe/Madrid): cuenta reservas y lista de espera, también las faltas.
   if p.monthly_class_limit is not null then
    select count(*) into monthly from public.class_enrollments ce join public.classes c on c.id=ce.class_id where ce.user_id=new.user_id and ce.tenant_id=new.tenant_id and ce.status in ('booked','waitlist') and ce.intent<>'not_going' and c.status<>'cancelled' and c.id<>new.class_id and date_trunc('month',c.starts_at at time zone 'Europe/Madrid')=date_trunc('month',s)
     and extract(dow from c.starts_at at time zone 'Europe/Madrid')::int=any(p.allowed_weekdays) and (cardinality(p.allowed_activity_type_ids)=0 or c.activity_type_id=any(p.allowed_activity_type_ids));
    if monthly>=p.monthly_class_limit then why:='Has alcanzado el límite mensual de clases'; continue; end if;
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

-- Notas médicas: fuera de profiles porque otros socios pueden leer perfiles.
create table public.member_health_notes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  notes text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select, insert, update, delete on public.member_health_notes to authenticated;
grant all on public.member_health_notes to service_role;
alter table public.member_health_notes enable row level security;

create or replace function public.can_read_health_notes(_user uuid)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select auth.uid() is not null and (auth.uid() = _user or exists(
    select 1 from public.tenant_members me join public.tenant_members them on them.tenant_id = me.tenant_id
    where me.user_id = auth.uid() and me.status = 'active' and me.role in ('coach','admin') and them.user_id = _user))
$function$;
revoke all on function public.can_read_health_notes(uuid) from public, anon;
grant execute on function public.can_read_health_notes(uuid) to authenticated;

create policy "health notes read own or gym staff" on public.member_health_notes for select to authenticated using (public.can_read_health_notes(user_id));
create policy "health notes insert own" on public.member_health_notes for insert to authenticated with check (user_id = auth.uid());
create policy "health notes update own" on public.member_health_notes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "health notes delete own" on public.member_health_notes for delete to authenticated using (user_id = auth.uid());

create or replace function public.validate_health_notes()
 returns trigger language plpgsql set search_path to 'public'
as $function$
begin
 new.notes := btrim(new.notes);
 if new.notes = '' or char_length(new.notes) > 500 then raise exception 'La nota médica debe tener entre 1 y 500 caracteres'; end if;
 return new;
end $function$;
create trigger validate_health_notes before insert or update on public.member_health_notes for each row execute function public.validate_health_notes();
create trigger set_updated_at before update on public.member_health_notes for each row execute function public.set_updated_at();