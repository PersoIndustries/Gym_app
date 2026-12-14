-- Invitados sin cuenta: ocupan plaza y cuentan para el mínimo (como Asistiré).

create table public.class_guests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  full_name text not null,
  note text not null,
  status text not null default 'booked' check (status in ('booked', 'waitlist')),
  attended boolean,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint class_guests_name_len check (char_length(trim(full_name)) between 1 and 80),
  constraint class_guests_note_len check (char_length(trim(note)) between 1 and 200)
);

create index class_guests_class_idx on public.class_guests(class_id);
create index class_guests_tenant_idx on public.class_guests(tenant_id);

alter table public.class_guests enable row level security;

create policy "class_guests member read" on public.class_guests for select to authenticated
  using (public.is_tenant_member(auth.uid(), tenant_id) and public.has_box_content_access(tenant_id));

grant select on public.class_guests to authenticated;
-- Escrituras solo vía RPCs security definer (add_class_guest / remove_class_guest).

-- Plazas ocupadas: socios booked + invitados booked.
create or replace function public.class_booked_spots(_class uuid, _except_user uuid default null)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce((
      select count(*)::int from public.class_enrollments e
      where e.class_id = _class and e.status = 'booked'
        and (_except_user is null or e.user_id <> _except_user)
    ), 0)
    + coalesce((
      select count(*)::int from public.class_guests g
      where g.class_id = _class and g.status = 'booked'
    ), 0);
$$;
revoke all on function public.class_booked_spots(uuid, uuid) from public, anon;
grant execute on function public.class_booked_spots(uuid, uuid) to authenticated, service_role;

create or replace function public.promote_waitlist(_class uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.classes;
  nxt_e uuid; e_at timestamptz;
  nxt_g uuid; g_at timestamptz;
begin
  select * into c from public.classes where id = _class for update;
  if not found then return; end if;
  if public.class_booked_spots(_class) >= c.capacity then return; end if;

  select id, created_at into nxt_e, e_at
    from public.class_enrollments where class_id = _class and status = 'waitlist'
    order by created_at limit 1;
  select id, created_at into nxt_g, g_at
    from public.class_guests where class_id = _class and status = 'waitlist'
    order by created_at limit 1;

  if nxt_e is null and nxt_g is null then return; end if;
  if nxt_g is null or (nxt_e is not null and e_at <= coalesce(g_at, e_at)) then
    update public.class_enrollments set status = 'booked', updated_at = now() where id = nxt_e;
  else
    update public.class_guests set status = 'booked', updated_at = now() where id = nxt_g;
  end if;
end;
$$;
revoke execute on function public.promote_waitlist(uuid) from public, anon, authenticated;

create or replace function public.add_class_guest(_class uuid, _name text, _note text) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.classes;
  uid uuid := auth.uid();
  nm text := trim(_name);
  nt text := trim(_note);
  st text;
begin
  if uid is null then raise exception 'Inicia sesión'; end if;
  select * into c from public.classes where id = _class for update;
  if not found or not public.can_manage_class(_class, 'add') then
    raise exception 'No tienes permiso para apuntar invitados';
  end if;
  if c.status = 'cancelled' or c.ends_at <= now() then raise exception 'Clase cerrada'; end if;
  if exists (
    select 1 from public.gym_events g
    where g.tenant_id = c.tenant_id and g.blocks_classes and g.starts_at < c.ends_at and g.ends_at > c.starts_at
  ) then raise exception 'Gimnasio cerrado'; end if;
  if char_length(nm) < 1 or char_length(nm) > 80 then raise exception 'Nombre no válido'; end if;
  if char_length(nt) < 1 or char_length(nt) > 200 then raise exception 'La nota es obligatoria'; end if;

  st := case when public.class_booked_spots(_class) >= c.capacity then 'waitlist' else 'booked' end;
  insert into public.class_guests(tenant_id, class_id, full_name, note, status, created_by)
  values (c.tenant_id, _class, nm, nt, st, uid);
  return st;
end;
$$;
revoke all on function public.add_class_guest(uuid, text, text) from public, anon;
grant execute on function public.add_class_guest(uuid, text, text) to authenticated, service_role;

create or replace function public.remove_class_guest(_id uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.class_guests;
  was_booked boolean;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  select * into g from public.class_guests where id = _id for update;
  if not found then raise exception 'Invitado no encontrado'; end if;
  if not public.can_manage_class(g.class_id, 'add') then
    raise exception 'No tienes permiso para quitar invitados';
  end if;
  was_booked := g.status = 'booked';
  delete from public.class_guests where id = _id;
  if was_booked then perform public.promote_waitlist(g.class_id); end if;
end;
$$;
revoke all on function public.remove_class_guest(uuid) from public, anon;
grant execute on function public.remove_class_guest(uuid) to authenticated, service_role;

create or replace function public.class_guests_list(_class uuid)
returns table(
  id uuid,
  full_name text,
  note text,
  status text,
  attended boolean,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select g.id, g.full_name,
    case when public.can_manage_class(_class, 'add') then g.note else null end,
    g.status, g.attended, g.created_at
  from public.class_guests g
  join public.classes c on c.id = g.class_id
  where g.class_id = _class
    and public.is_tenant_member(auth.uid(), c.tenant_id)
    and public.has_box_content_access(c.tenant_id)
  order by g.created_at;
$$;
revoke all on function public.class_guests_list(uuid) from public, anon;
grant execute on function public.class_guests_list(uuid) to authenticated;

create or replace function public.add_class_attendee(_class uuid, _user uuid) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.classes;
  st text;
  taken integer;
begin
  select * into c from public.classes where id = _class for update;
  if not found or not public.can_manage_class(_class, 'add') or not public.is_tenant_member(_user, c.tenant_id) then
    raise exception 'No tienes permiso para apuntar socios';
  end if;
  if c.status = 'cancelled' or c.ends_at <= now() then raise exception 'Clase cerrada'; end if;
  if exists (
    select 1 from public.gym_events g
    where g.tenant_id = c.tenant_id and g.blocks_classes and g.starts_at < c.ends_at and g.ends_at > c.starts_at
  ) then raise exception 'Gimnasio cerrado'; end if;
  taken := public.class_booked_spots(_class, _user);
  st := case when taken >= c.capacity then 'waitlist' else 'booked' end;
  insert into public.class_enrollments(tenant_id, class_id, user_id, intent, status)
  values (c.tenant_id, _class, _user, 'going', st)
  on conflict (class_id, user_id) do update set intent = 'going', status = excluded.status;
  return st;
end;
$$;

create or replace function public.book_class(_class uuid, _intent text) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.classes;
  uid uuid := auth.uid();
  taken int;
  st text;
  cur text;
begin
  select * into c from public.classes where id = _class for update;
  if not found or not public.is_tenant_member(uid, c.tenant_id) then raise exception 'forbidden'; end if;
  if _intent not in ('going', 'maybe', 'not_going') then raise exception 'bad intent'; end if;
  if c.status = 'cancelled' then raise exception 'Clase cancelada'; end if;
  if c.starts_at <= now() then raise exception 'La clase ya ha comenzado'; end if;
  select status into cur from public.class_enrollments where class_id = _class and user_id = uid;
  if _intent <> 'not_going' and exists (
    select 1 from public.gym_events e
    where e.tenant_id = c.tenant_id and e.blocks_classes and e.starts_at < c.ends_at and e.ends_at > c.starts_at
  ) then raise exception 'Gimnasio cerrado'; end if;
  if _intent = 'not_going' then st := 'declined';
  elsif cur = 'booked' then st := 'booked';
  else
    taken := public.class_booked_spots(_class, uid);
    st := case when taken >= c.capacity then 'waitlist' else 'booked' end;
  end if;
  insert into public.class_enrollments(tenant_id, class_id, user_id, status, intent)
  values (c.tenant_id, _class, uid, st, _intent)
  on conflict (class_id, user_id) do update set intent = excluded.intent, status = excluded.status;
  if st = 'declined' and cur = 'booked' then perform public.promote_waitlist(_class); end if;
  return st;
end;
$$;

create or replace function public.cancel_underfilled_classes() returns integer
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  with target as (
    select c.id from public.classes c
    where c.status = 'scheduled'
      and c.starts_at > now()
      and c.starts_at <= now() + make_interval(hours => c.cancel_hours_before)
      and public.class_booked_spots(c.id) < c.min_attendees
  )
  update public.classes
  set status = 'cancelled', cancelled_reason = 'No se alcanzó el mínimo de asistentes'
  where id in (select id from target);
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.class_attendance(_tenant uuid, _from timestamptz, _to timestamptz)
returns table(class_id uuid, going integer, maybe integer, not_going integer, waitlist integer)
language sql
stable
security definer
set search_path = public
as $$
  with visible as (
    select c.id
    from public.classes c
    where c.tenant_id = _tenant
      and c.starts_at >= _from and c.starts_at < _to
      and public.is_tenant_member(auth.uid(), _tenant)
      and public.has_box_content_access(_tenant)
  ),
  enroll as (
    select e.class_id,
      count(*) filter (where e.intent = 'going' and e.status = 'booked')::int as going,
      count(*) filter (where e.intent = 'maybe')::int as maybe,
      count(*) filter (where e.intent = 'not_going')::int as not_going,
      count(*) filter (where e.status = 'waitlist')::int as waitlist
    from public.class_enrollments e
    join visible v on v.id = e.class_id
    group by e.class_id
  ),
  guests as (
    select g.class_id,
      count(*) filter (where g.status = 'booked')::int as going,
      count(*) filter (where g.status = 'waitlist')::int as waitlist
    from public.class_guests g
    join visible v on v.id = g.class_id
    group by g.class_id
  )
  select coalesce(e.class_id, g.class_id),
    coalesce(e.going, 0) + coalesce(g.going, 0),
    coalesce(e.maybe, 0),
    coalesce(e.not_going, 0),
    coalesce(e.waitlist, 0) + coalesce(g.waitlist, 0)
  from enroll e
  full outer join guests g on e.class_id = g.class_id;
$$;

create or replace function public.notify_late_dropout() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare c public.classes; n integer;
begin
  if old.status <> 'booked' or old.intent <> 'going' then return null; end if;
  if tg_op = 'UPDATE' and new.status = 'booked' and new.intent = 'going' then return null; end if;
  select * into c from public.classes where id = old.class_id;
  if not found or c.status <> 'scheduled' or c.coach_id is null or c.coach_id = old.user_id
     or c.starts_at <= now() or c.starts_at > now() + interval '2 hours' then return null; end if;
  n := public.class_booked_spots(c.id);
  perform public.enqueue_notification(c.coach_id, c.tenant_id, 'late_dropout', 'Baja de última hora',
    'Una persona se ha dado de baja de ' || c.title || ' de las ' || to_char(c.starts_at at time zone 'Europe/Madrid', 'HH24:MI')
    || '. ' || case when n = 1 then 'Queda 1 persona apuntada.' else 'Quedan ' || n || ' personas apuntadas.' end,
    '/class/' || c.id, 'drop:' || c.id || ':' || old.user_id);
  return null;
end;
$$;

create or replace function public.enqueue_due_notifications() returns void
language plpgsql
security definer
set search_path = public
as $$
declare r record; local_now timestamp := now() at time zone 'Europe/Madrid'; week_start timestamptz;
begin
  delete from public.notifications where created_at < now() - interval '30 days';

  for r in select c.id, c.tenant_id, c.title, c.starts_at, e.user_id from public.classes c
      join public.class_enrollments e on e.class_id = c.id and e.status = 'booked' and e.intent = 'going'
      where c.status = 'scheduled' and c.starts_at > now() and c.starts_at <= now() + interval '60 minutes' loop
    perform public.enqueue_notification(r.user_id, r.tenant_id, 'class_reminder', 'Tu clase empieza pronto',
      r.title || ' a las ' || to_char(r.starts_at at time zone 'Europe/Madrid', 'HH24:MI') || '. ¡Te esperamos!', '/class/' || r.id, 'rem:' || r.id);
  end loop;

  for r in select c.id, c.tenant_id, c.title, c.starts_at, c.coach_id,
        public.class_booked_spots(c.id) as going
      from public.classes c
      where c.coach_id is not null and c.status = 'scheduled' and c.starts_at > now() and c.starts_at <= now() + interval '60 minutes' loop
    perform public.enqueue_notification(r.coach_id, r.tenant_id, 'class_reminder', 'Das clase pronto',
      r.title || ' a las ' || to_char(r.starts_at at time zone 'Europe/Madrid', 'HH24:MI') || '. '
      || case when r.going = 1 then 'Hay 1 persona apuntada.' else 'Hay ' || r.going || ' personas apuntadas.' end,
      '/class/' || r.id, 'remc:' || r.id);
  end loop;

  for r in select c.id, c.tenant_id, c.title, c.starts_at, c.cancel_hours_before, e.user_id,
        c.min_attendees - public.class_booked_spots(c.id) as missing
      from public.classes c join public.class_enrollments e on e.class_id = c.id and e.status = 'booked' and e.intent = 'going'
      where c.status = 'scheduled' and c.starts_at > now() + make_interval(hours => c.cancel_hours_before)
        and c.starts_at <= now() + make_interval(hours => c.cancel_hours_before + 2) loop
    if r.missing > 0 then
      perform public.enqueue_notification(r.user_id, r.tenant_id, 'class_at_risk', 'Tu clase puede cancelarse',
        r.title || ' de las ' || to_char(r.starts_at at time zone 'Europe/Madrid', 'HH24:MI') || ' necesita ' || r.missing || ' persona(s) más antes de las '
        || to_char((r.starts_at - make_interval(hours => r.cancel_hours_before)) at time zone 'Europe/Madrid', 'HH24:MI') || '. ¡Anima a alguien!',
        '/class/' || r.id, 'risk:' || r.id);
    end if;
  end loop;

  for r in select c.id, c.tenant_id, c.title, c.starts_at, c.cancel_hours_before, c.coach_id,
        c.min_attendees - public.class_booked_spots(c.id) as missing
      from public.classes c
      where c.coach_id is not null and c.status = 'scheduled' and c.starts_at > now() + make_interval(hours => c.cancel_hours_before)
        and c.starts_at <= now() + make_interval(hours => c.cancel_hours_before + 2) loop
    if r.missing > 0 then
      perform public.enqueue_notification(r.coach_id, r.tenant_id, 'class_at_risk', 'Tu clase puede cancelarse',
        'La clase que impartes, ' || r.title || ' de las ' || to_char(r.starts_at at time zone 'Europe/Madrid', 'HH24:MI') || ', necesita ' || r.missing
        || ' persona(s) más antes de las ' || to_char((r.starts_at - make_interval(hours => r.cancel_hours_before)) at time zone 'Europe/Madrid', 'HH24:MI') || ' o se cancelará.',
        '/class/' || r.id, 'riskc:' || r.id);
    end if;
  end loop;

  for r in select c.id, c.tenant_id, c.title, c.starts_at from public.classes c
      where c.notify_wod_at is not null and c.notify_wod_at <= now() and c.wod_notified_at is null loop
    if r.starts_at > now() then
      perform public.enqueue_notification(e.user_id, r.tenant_id, 'wod_published', 'Entreno publicado',
        'Ya puedes ver lo que toca en ' || r.title || ' (' || to_char(r.starts_at at time zone 'Europe/Madrid', 'DD/MM HH24:MI') || ').',
        '/class/' || r.id, 'wod:' || r.id || ':sched')
      from public.class_enrollments e where e.class_id = r.id and e.status = 'booked' and e.intent = 'going';
    end if;
    update public.classes set notify_wod_at = null, wod_notified_at = now() where id = r.id;
  end loop;

  if extract(dow from local_now) = 0 and extract(hour from local_now) >= 19 then
    week_start := (date_trunc('day', local_now) + interval '1 day') at time zone 'Europe/Madrid';
    for r in select m.user_id, m.tenant_id, t.name, (select count(*) from public.classes c where c.tenant_id = m.tenant_id and c.status = 'scheduled'
          and c.starts_at >= week_start and c.starts_at < week_start + interval '7 days') as n
        from public.tenant_members m join public.tenants t on t.id = m.tenant_id where m.status = 'active' loop
      if r.n > 0 then
        perform public.enqueue_notification(r.user_id, r.tenant_id, 'weekly_digest', 'Nueva semana en ' || r.name,
          'Hay ' || r.n || ' clases la semana que viene. Reserva las tuyas antes de que se llenen.', '/calendar',
          'week:' || r.tenant_id || ':' || to_char(local_now, 'YYYYMMDD'));
      end if;
    end loop;
  end if;

  for r in select ev.id, ev.tenant_id, ev.title, ev.starts_at, u.user_id, (ev.starts_at <= now() + interval '24 hours') as last_day
      from public.community_events ev
      join lateral (select public.event_notice_recipients(ev.scope, ev.tenant_id) as user_id) u on true
      where ev.status = 'published'
        and ((ev.starts_at > now() + interval '4 days' and ev.starts_at <= now() + interval '5 days')
          or (ev.starts_at > now() + interval '12 hours' and ev.starts_at <= now() + interval '24 hours'))
        and not exists (select 1 from public.event_participants p where p.event_id = ev.id and p.user_id = u.user_id) loop
    perform public.enqueue_notification(r.user_id, r.tenant_id, 'event_closing',
      case when r.last_day then 'Último día para apuntarte' else 'Quedan 5 días para apuntarte' end,
      r.title || ' es el ' || to_char(r.starts_at at time zone 'Europe/Madrid', 'DD/MM') || ' y aún no te has inscrito.',
      '/events/' || r.id, case when r.last_day then 'ev1:' else 'ev5:' end || r.id);
  end loop;
end;
$$;
revoke execute on function public.enqueue_due_notifications() from public, anon, authenticated;
grant execute on function public.enqueue_due_notifications() to service_role;
