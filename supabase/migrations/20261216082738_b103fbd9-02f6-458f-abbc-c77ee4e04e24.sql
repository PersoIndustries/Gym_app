create table public.user_activity (
  id uuid primary key default gen_random_uuid(),
  bucket timestamptz not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  tenant_id uuid references public.tenants(id) on delete cascade,
  opens integer not null default 0,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index user_activity_slot_key on public.user_activity (bucket, user_id, (coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid)));
create index user_activity_tenant_bucket_idx on public.user_activity (tenant_id, bucket);
create index user_activity_user_idx on public.user_activity (user_id);
create index user_activity_seen_idx on public.user_activity (last_seen_at);
grant select on public.user_activity to authenticated;
grant all on public.user_activity to service_role;
alter table public.user_activity enable row level security;
create policy "Platform staff read activity" on public.user_activity for select to authenticated using (public.is_platform_staff(auth.uid()));

create table public.user_logins (
  session_id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index user_logins_created_idx on public.user_logins (created_at);
create index user_logins_user_idx on public.user_logins (user_id);
grant select on public.user_logins to authenticated;
grant all on public.user_logins to service_role;
alter table public.user_logins enable row level security;
create policy "Platform staff read logins" on public.user_logins for select to authenticated using (public.is_platform_staff(auth.uid()));

insert into public.user_logins (session_id, user_id, created_at)
select s.id, s.user_id, s.created_at from auth.sessions s join public.profiles p on p.id = s.user_id
on conflict do nothing;

create or replace function public.touch_activity(_tenant uuid default null, _open boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_tenant uuid;
  v_sid uuid;
begin
  if v_uid is null then return; end if;
  if _tenant is not null then
    select m.tenant_id into v_tenant from public.tenant_members m
     where m.user_id = v_uid and m.tenant_id = _tenant and m.status = 'active' limit 1;
  end if;
  insert into public.user_activity (bucket, user_id, tenant_id, opens, last_seen_at)
  values (date_trunc('hour', now()), v_uid, v_tenant, case when _open then 1 else 0 end, now())
  on conflict (bucket, user_id, (coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  do update set opens = public.user_activity.opens + excluded.opens, last_seen_at = now(), updated_at = now();
  begin
    v_sid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
  exception when others then v_sid := null;
  end;
  if v_sid is not null then
    insert into public.user_logins (session_id, user_id) values (v_sid, v_uid) on conflict do nothing;
  end if;
end $$;
revoke execute on function public.touch_activity(uuid, boolean) from public, anon;
grant execute on function public.touch_activity(uuid, boolean) to authenticated;

create or replace function public.platform_metrics(_days integer default 30, _tenant uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_tz constant text := 'Europe/Madrid';
  v_n integer := least(greatest(coalesce(_days, 30), 1), 365);
  v_today date := (now() at time zone v_tz)::date;
  v_d0 date;
  v_t0 timestamptz;
  v_t1 timestamptz;
  v_month timestamptz;
  j_days jsonb; j_hours jsonb; j_tenants jsonb; j_totals jsonb;
begin
  if not public.is_platform_staff(auth.uid()) then
    raise exception 'Solo el equipo de plataforma puede ver las métricas' using errcode = '42501';
  end if;
  v_d0 := v_today - (v_n - 1);
  v_t0 := v_d0::timestamp at time zone v_tz;
  v_t1 := (v_today + 1)::timestamp at time zone v_tz;
  v_month := date_trunc('month', v_today)::timestamp at time zone v_tz;

  delete from public.user_activity a where a.bucket < now() - interval '400 days';
  delete from public.user_logins l where l.created_at < now() - interval '400 days';

  with days as (select g::date as day from generate_series(v_d0::timestamp, v_today::timestamp, interval '1 day') g),
  act as (
    select (a.bucket at time zone v_tz)::date as day, count(distinct a.user_id) as users, coalesce(sum(a.opens), 0) as opens
    from public.user_activity a where a.bucket >= v_t0 and (_tenant is null or a.tenant_id = _tenant) group by 1),
  peak as (
    select x.day, max(x.c) as peak from (
      select (a.bucket at time zone v_tz)::date as day, a.bucket, count(distinct a.user_id) as c
      from public.user_activity a where a.bucket >= v_t0 and (_tenant is null or a.tenant_id = _tenant) group by 1, 2) x group by 1),
  lg as (
    select (l.created_at at time zone v_tz)::date as day, count(*) as n from public.user_logins l
    where l.created_at >= v_t0 and (_tenant is null or exists (select 1 from public.tenant_members m where m.user_id = l.user_id and m.tenant_id = _tenant)) group by 1),
  su as (
    select (p.created_at at time zone v_tz)::date as day, count(*) as n from public.profiles p
    where p.created_at >= v_t0 and (_tenant is null or exists (select 1 from public.tenant_members m where m.user_id = p.id and m.tenant_id = _tenant)) group by 1),
  jn as (
    select (m.created_at at time zone v_tz)::date as day, count(*) as n from public.tenant_members m
    where m.created_at >= v_t0 and (_tenant is null or m.tenant_id = _tenant) group by 1),
  bk as (
    select (e.created_at at time zone v_tz)::date as day, count(*) as n from public.class_enrollments e
    where e.created_at >= v_t0 and e.intent = 'going' and (_tenant is null or e.tenant_id = _tenant) group by 1),
  cl as (
    select (c.starts_at at time zone v_tz)::date as day, count(*) as classes, coalesce(sum(c.capacity), 0) as capacity
    from public.classes c where c.starts_at >= v_t0 and c.starts_at < v_t1 and c.status <> 'cancelled' and (_tenant is null or c.tenant_id = _tenant) group by 1),
  en as (
    select (c.starts_at at time zone v_tz)::date as day,
      count(*) filter (where e.status = 'booked') as spots,
      count(*) filter (where e.status = 'booked' and e.attended) as attended,
      count(*) filter (where e.status = 'booked' and e.attended is false and c.ends_at < now()) as absent
    from public.class_enrollments e join public.classes c on c.id = e.class_id
    where c.starts_at >= v_t0 and c.starts_at < v_t1 and c.status <> 'cancelled' and (_tenant is null or c.tenant_id = _tenant) group by 1),
  nt as (
    select (n.created_at at time zone v_tz)::date as day, count(*) as n from public.notifications n
    where n.created_at >= v_t0 and (_tenant is null or n.tenant_id = _tenant) group by 1)
  select jsonb_agg(jsonb_build_object(
    'day', d.day, 'active', coalesce(act.users, 0), 'opens', coalesce(act.opens, 0), 'peak', coalesce(peak.peak, 0),
    'logins', coalesce(lg.n, 0), 'signups', coalesce(su.n, 0), 'joins', coalesce(jn.n, 0), 'bookings', coalesce(bk.n, 0),
    'classes', coalesce(cl.classes, 0), 'capacity', coalesce(cl.capacity, 0), 'spots', coalesce(en.spots, 0),
    'attended', coalesce(en.attended, 0), 'absent', coalesce(en.absent, 0), 'notices', coalesce(nt.n, 0)) order by d.day)
  into j_days
  from days d left join act on act.day = d.day left join peak on peak.day = d.day left join lg on lg.day = d.day
    left join su on su.day = d.day left join jn on jn.day = d.day left join bk on bk.day = d.day
    left join cl on cl.day = d.day left join en on en.day = d.day left join nt on nt.day = d.day;

  with hrs as (select g as h from generate_series(0, 23) g),
  ah as (
    select extract(hour from a.bucket at time zone v_tz)::int as h, count(*) as slots
    from (select distinct a2.bucket, a2.user_id from public.user_activity a2 where a2.bucket >= v_t0 and (_tenant is null or a2.tenant_id = _tenant)) a group by 1),
  bh as (
    select extract(hour from e.created_at at time zone v_tz)::int as h, count(*) as n from public.class_enrollments e
    where e.created_at >= v_t0 and e.intent = 'going' and (_tenant is null or e.tenant_id = _tenant) group by 1)
  select jsonb_agg(jsonb_build_object('hour', hrs.h, 'users', coalesce(ah.slots, 0), 'bookings', coalesce(bh.n, 0)) order by hrs.h)
  into j_hours from hrs left join ah on ah.h = hrs.h left join bh on bh.h = hrs.h;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'name', t.name, 'status', t.status, 'plan_id', s.plan_id,
    'members', (select count(*) from public.tenant_members m where m.tenant_id = t.id and m.status = 'active'),
    'staff', (select count(*) from public.tenant_members m where m.tenant_id = t.id and m.role <> 'athlete'),
    'activity_types', (select count(*) from public.activity_types a where a.tenant_id = t.id),
    'member_plans', (select count(*) from public.membership_plans mp where mp.tenant_id = t.id),
    'max_members', sp.max_members, 'max_staff', sp.max_staff, 'max_activity_types', sp.max_activity_types, 'max_member_plans', sp.max_member_plans,
    'pending_requests', (select count(*) from public.tenant_join_requests r where r.tenant_id = t.id and r.status = 'pending'),
    'active_today', (select count(distinct a.user_id) from public.user_activity a where a.tenant_id = t.id and a.bucket >= v_today::timestamp at time zone v_tz),
    'active_7d', (select count(distinct a.user_id) from public.user_activity a where a.tenant_id = t.id and a.bucket >= now() - interval '7 days'),
    'active_30d', (select count(distinct a.user_id) from public.user_activity a where a.tenant_id = t.id and a.bucket >= now() - interval '30 days'),
    'new_members', (select count(*) from public.tenant_members m where m.tenant_id = t.id and m.created_at >= v_t0),
    'classes', (select count(*) from public.classes c where c.tenant_id = t.id and c.starts_at >= v_t0 and c.starts_at < v_t1 and c.status <> 'cancelled'),
    'capacity', (select coalesce(sum(c.capacity), 0) from public.classes c where c.tenant_id = t.id and c.starts_at >= v_t0 and c.starts_at < v_t1 and c.status <> 'cancelled'),
    'spots', (select count(*) from public.class_enrollments e join public.classes c on c.id = e.class_id where c.tenant_id = t.id and c.starts_at >= v_t0 and c.starts_at < v_t1 and c.status <> 'cancelled' and e.status = 'booked'),
    'attended', (select count(*) from public.class_enrollments e join public.classes c on c.id = e.class_id where c.tenant_id = t.id and c.starts_at >= v_t0 and c.starts_at < v_t1 and c.status <> 'cancelled' and e.status = 'booked' and e.attended)
  ) order by t.name), '[]'::jsonb)
  into j_tenants
  from public.tenants t left join public.tenant_subscriptions s on s.tenant_id = t.id left join public.saas_plans sp on sp.id = s.plan_id;

  select jsonb_build_object(
    'days', v_n,
    'tracking_since', (select min(a.bucket) from public.user_activity a),
    'online_now', (select count(distinct a.user_id) from public.user_activity a where a.last_seen_at > now() - interval '6 minutes' and (_tenant is null or a.tenant_id = _tenant)),
    'active_today', (select count(distinct a.user_id) from public.user_activity a where a.bucket >= v_today::timestamp at time zone v_tz and (_tenant is null or a.tenant_id = _tenant)),
    'active_7d', (select count(distinct a.user_id) from public.user_activity a where a.bucket >= now() - interval '7 days' and (_tenant is null or a.tenant_id = _tenant)),
    'active_30d', (select count(distinct a.user_id) from public.user_activity a where a.bucket >= now() - interval '30 days' and (_tenant is null or a.tenant_id = _tenant)),
    'logins_today', (select count(*) from public.user_logins l where l.created_at >= v_today::timestamp at time zone v_tz),
    'logins_month', (select count(*) from public.user_logins l where l.created_at >= v_month),
    'logins_30d', (select count(*) from public.user_logins l where l.created_at >= now() - interval '30 days'),
    'users_total', (select count(*) from auth.users),
    'users_signed_30d', (select count(*) from auth.users u where u.last_sign_in_at >= now() - interval '30 days'),
    'users_signed_month', (select count(*) from auth.users u where u.last_sign_in_at >= v_month),
    'providers', (select coalesce(jsonb_object_agg(x.provider, x.c), '{}'::jsonb) from (select i.provider, count(*) as c from auth.identities i group by 1) x),
    'db_bytes', pg_database_size(current_database()),
    'storage_bytes', (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o),
    'storage_objects', (select count(*) from storage.objects),
    'push_devices', (select count(*) from public.push_subscriptions),
    'push_users', (select count(distinct ps.user_id) from public.push_subscriptions ps),
    'notices_pending', (select count(*) from public.notifications n where n.sent_at is null),
    'notices_24h', (select count(*) from public.notifications n where n.created_at >= now() - interval '24 hours'),
    'notices_7d', (select count(*) from public.notifications n where n.created_at >= now() - interval '7 days'),
    'connections', (select count(*) from pg_stat_activity),
    'max_connections', current_setting('max_connections')::int
  ) into j_totals;

  return jsonb_build_object('days', coalesce(j_days, '[]'::jsonb), 'hours', coalesce(j_hours, '[]'::jsonb), 'tenants', j_tenants, 'totals', j_totals);
end $$;
revoke execute on function public.platform_metrics(integer, uuid) from public, anon;
grant execute on function public.platform_metrics(integer, uuid) to authenticated;