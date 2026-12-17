create or replace function public.platform_ops_now() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_staff(auth.uid()) then
    raise exception 'Solo el equipo de plataforma puede ver las métricas' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'connections_active', (select count(*) from pg_stat_activity s where s.state = 'active' and s.pid <> pg_backend_pid()),
    'notices_queued', (select count(*) from public.notifications n where n.sent_at is null and n.created_at > now() - interval '6 hours'),
    'notices_expired_7d', (select count(*) from public.notifications n where n.sent_at is null and n.created_at <= now() - interval '6 hours' and n.created_at >= now() - interval '7 days')
  );
end $$;
revoke execute on function public.platform_ops_now() from public, anon;
grant execute on function public.platform_ops_now() to authenticated;

create or replace function public.gym_metrics(_tenant uuid, _month date default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_tz constant text := 'Europe/Madrid';
  v_today date := (now() at time zone v_tz)::date;
  v_m0 date := date_trunc('month', coalesce(_month, v_today))::date;
  v_m1 date := (v_m0 + interval '1 month')::date;
  v_t0 timestamptz := v_m0::timestamp at time zone v_tz;
  v_t1 timestamptz := v_m1::timestamp at time zone v_tz;
  v_ws integer;
  j_totals jsonb; j_days jsonb; j_acts jsonb; j_members jsonb; j_coaches jsonb; j_slots jsonb;
begin
  if auth.uid() is null or not public.has_tenant_permission(auth.uid(), _tenant, 'members.view_metrics') then
    raise exception 'No tienes permiso para ver las métricas de este gimnasio' using errcode = '42501';
  end if;
  select s.week_starts_on into v_ws from public.tenant_settings s where s.tenant_id = _tenant;
  v_ws := coalesce(v_ws, 1);

  with clx as materialized (
    select c.id, c.activity_type_id, c.coach_id, c.coach_name, c.capacity,
      (c.starts_at at time zone v_tz) as local_start, (c.ends_at < now()) as done,
      (select count(*) from public.class_enrollments e where e.class_id = c.id and e.status = 'booked' and e.intent = 'going') as spots,
      (select count(*) from public.class_enrollments e where e.class_id = c.id and e.status = 'booked' and e.intent = 'going' and e.attended) as attended,
      (select count(*) from public.class_enrollments e where e.class_id = c.id and e.status = 'booked' and e.intent = 'going' and e.attended is false) as absent,
      (select count(*) from public.class_enrollments e where e.class_id = c.id and e.status = 'booked' and e.intent = 'going' and e.attended is null) as unmarked,
      (select count(*) from public.class_enrollments e where e.class_id = c.id and e.status = 'waitlist') as waitlist,
      (select count(*) from public.class_guests g where g.class_id = c.id and g.status = 'booked') as guests
    from public.classes c
    where c.tenant_id = _tenant and c.starts_at >= v_t0 and c.starts_at < v_t1 and c.status <> 'cancelled'),
  ue as materialized (
    select e.user_id, c.activity_type_id, c.done, e.status, e.intent, e.attended
    from public.class_enrollments e join clx c on c.id = e.class_id),
  act as materialized (
    select (a.bucket at time zone v_tz)::date as day, a.user_id
    from public.user_activity a where a.tenant_id = _tenant and a.bucket >= v_t0 and a.bucket < v_t1),
  mem as materialized (
    select m.user_id, m.role::text as role, m.status, m.created_at,
      case when p.hide_attendance then 'Anónimo'
           when p.show_alias and nullif(trim(p.alias), '') is not null then
             case when p.full_name is not null then p.alias || ' (' || p.full_name || ')' else p.alias end
           else coalesce(p.full_name, 'Atleta') end as name
    from public.tenant_members m left join public.profiles p on p.id = m.user_id
    where m.tenant_id = _tenant),
  days as (select g::date as day from generate_series(v_m0::timestamp, (v_m1 - 1)::timestamp, interval '1 day') g)
  select
    (select jsonb_agg(jsonb_build_object(
        'day', d.day,
        'classes', (select count(*) from clx c where c.local_start::date = d.day),
        'spots', (select coalesce(sum(c.spots), 0) from clx c where c.local_start::date = d.day),
        'attended', (select coalesce(sum(c.attended), 0) from clx c where c.local_start::date = d.day),
        'absent', (select coalesce(sum(c.absent), 0) from clx c where c.local_start::date = d.day and c.done),
        'app_active', (select count(distinct a.user_id) from act a where a.day = d.day)) order by d.day) from days d),
    (select coalesce(jsonb_agg(to_jsonb(x) order by x.name), '[]'::jsonb) from (
        select coalesce(c.activity_type_id::text, 'none') as id, coalesce(a.name, 'Sin actividad') as name,
          count(*) as classes, count(*) filter (where c.done) as done,
          coalesce(sum(c.capacity) filter (where c.done), 0) as capacity,
          coalesce(sum(c.spots) filter (where c.done), 0) as spots,
          coalesce(sum(c.attended), 0) as attended, coalesce(sum(c.absent) filter (where c.done), 0) as absent,
          (select count(distinct u.user_id) from ue u where u.activity_type_id is not distinct from c.activity_type_id and u.status = 'booked' and u.attended) as people
        from clx c left join public.activity_types a on a.id = c.activity_type_id
        group by c.activity_type_id, a.name) x),
    (select coalesce(jsonb_agg(to_jsonb(x) order by x.name), '[]'::jsonb) from (
        select m.name, m.role, m.status,
          (m.created_at >= v_t0 and m.created_at < v_t1) as is_new,
          (select count(*) from ue u where u.user_id = m.user_id and u.status = 'booked' and u.attended) as attended,
          (select count(*) from ue u where u.user_id = m.user_id and u.status = 'booked' and u.intent = 'going' and u.attended is false and u.done) as absent,
          (select count(*) from ue u where u.user_id = m.user_id and u.status in ('booked', 'waitlist') and u.intent = 'going') as booked,
          (select coalesce(jsonb_object_agg(y.k, y.n), '{}'::jsonb) from (
              select coalesce(u.activity_type_id::text, 'none') as k, count(*) as n from ue u
              where u.user_id = m.user_id and u.status = 'booked' and u.attended group by 1) y) as by_activity,
          (select max(c.starts_at) from public.class_enrollments e join public.classes c on c.id = e.class_id
            where e.user_id = m.user_id and c.tenant_id = _tenant and e.attended and c.starts_at < v_t1) as last_class,
          (select max(a.last_seen_at) from public.user_activity a where a.user_id = m.user_id and a.tenant_id = _tenant) as last_seen,
          pl.plans, coalesce(pl.has_plan, false) as has_plan, pl.monthly_limit, pl.weekly_limit,
          (select coalesce(max(w.n), 0) from (
              select count(*) as n from public.class_enrollments e join public.classes c on c.id = e.class_id
              where e.user_id = m.user_id and c.tenant_id = _tenant and c.status <> 'cancelled'
                and e.status in ('booked', 'waitlist') and e.intent = 'going'
                and c.starts_at >= v_t0 - interval '7 days' and c.starts_at < v_t1 + interval '7 days'
              group by ((c.starts_at at time zone v_tz)::date - ((extract(dow from c.starts_at at time zone v_tz)::int - v_ws + 7) % 7))
              having ((c.starts_at at time zone v_tz)::date - ((extract(dow from c.starts_at at time zone v_tz)::int - v_ws + 7) % 7)) + 6 >= v_m0
                 and ((c.starts_at at time zone v_tz)::date - ((extract(dow from c.starts_at at time zone v_tz)::int - v_ws + 7) % 7)) < v_m1) w) as max_week
        from mem m left join lateral (
          select string_agg(distinct mp.name, ', ') as plans, true as has_plan,
            case when bool_or(mp.monthly_class_limit is null) then null else max(mp.monthly_class_limit) end as monthly_limit,
            case when bool_or(mp.weekly_class_limit is null) then null else max(mp.weekly_class_limit) end as weekly_limit
          from public.user_memberships um join public.membership_plans mp on mp.id = um.plan_id
          where um.tenant_id = _tenant and um.user_id = m.user_id and um.status = 'active'
            and um.starts_on < v_m1 and (um.ends_on is null or um.ends_on >= v_m0)
          having count(*) > 0) pl on true) x),
    (select coalesce(jsonb_agg(to_jsonb(x) order by x.classes desc, x.name), '[]'::jsonb) from (
        select coalesce(nullif(trim(c.coach_name), ''), p.full_name, 'Sin profesor') as name,
          count(*) filter (where c.done) as classes, coalesce(sum(c.capacity) filter (where c.done), 0) as capacity,
          coalesce(sum(c.spots) filter (where c.done), 0) as spots, coalesce(sum(c.attended), 0) as attended
        from clx c left join public.profiles p on p.id = c.coach_id group by 1) x),
    (select coalesce(jsonb_agg(to_jsonb(x) order by x.weekday, x.hour), '[]'::jsonb) from (
        select extract(isodow from c.local_start)::int as weekday, extract(hour from c.local_start)::int as hour,
          count(*) as classes, coalesce(sum(c.capacity), 0) as capacity, coalesce(sum(c.spots), 0) as spots, coalesce(sum(c.attended), 0) as attended
        from clx c where c.done group by 1, 2) x),
    jsonb_build_object(
      'month', v_m0,
      'members', (select count(*) from mem m where m.status = 'active'),
      'suspended', (select count(*) from mem m where m.status = 'suspended'),
      'new_members', (select count(*) from mem m where m.created_at >= v_t0 and m.created_at < v_t1),
      'classes', (select count(*) from clx),
      'classes_done', (select count(*) from clx c where c.done),
      'cancelled', (select count(*) from public.classes c where c.tenant_id = _tenant and c.starts_at >= v_t0 and c.starts_at < v_t1 and c.status = 'cancelled'),
      'capacity', (select coalesce(sum(c.capacity), 0) from clx c where c.done),
      'spots', (select coalesce(sum(c.spots), 0) from clx c where c.done),
      'bookings', (select coalesce(sum(c.spots), 0) from clx c),
      'attended', (select coalesce(sum(c.attended), 0) from clx c),
      'absent', (select coalesce(sum(c.absent), 0) from clx c where c.done),
      'unmarked', (select coalesce(sum(c.unmarked), 0) from clx c where c.done),
      'waitlist', (select coalesce(sum(c.waitlist), 0) from clx c),
      'guests', (select coalesce(sum(c.guests), 0) from clx c),
      'attendees', (select count(distinct u.user_id) from ue u where u.status = 'booked' and u.attended),
      'app_active', (select count(distinct a.user_id) from act a),
      'tracking_since', (select min(a.bucket) from public.user_activity a where a.tenant_id = _tenant))
  into j_days, j_acts, j_members, j_coaches, j_slots, j_totals;

  return jsonb_build_object('totals', j_totals, 'days', coalesce(j_days, '[]'::jsonb), 'activities', j_acts,
    'members', j_members, 'coaches', j_coaches, 'slots', j_slots);
end $$;
revoke execute on function public.gym_metrics(uuid, date) from public, anon;
grant execute on function public.gym_metrics(uuid, date) to authenticated;