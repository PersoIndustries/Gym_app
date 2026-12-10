ALTER TABLE public.notifications ADD COLUMN read_at timestamptz;
UPDATE public.notifications SET read_at = created_at WHERE read_at IS NULL;
CREATE INDEX notifications_user_recent_idx ON public.notifications (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.validate_notification_prefs() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
begin
  if not (new.disabled <@ array['class_reminder','waitlist_promoted','class_cancelled','class_at_risk','weekly_digest','event_new','event_closing','wod_published','announcement','late_dropout']) then
    raise exception 'Aviso desconocido'; end if;
  return new;
end $$;

-- Internal: stores one notice unless the user turned that kind off. Without a device it is closed for push and stays in the in-app inbox.
CREATE OR REPLACE FUNCTION public.enqueue_notification(_user uuid, _tenant uuid, _kind text, _title text, _body text, _url text, _key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if _user is null then return; end if;
  if exists (select 1 from public.notification_prefs p where p.user_id = _user and _kind = any(p.disabled)) then return; end if;
  insert into public.notifications (user_id, tenant_id, kind, title, body, url, dedupe_key, sent_at)
  values (_user, _tenant, _kind, _title, _body, _url, _key,
    case when exists (select 1 from public.push_subscriptions s where s.user_id = _user) then null else now() end)
  on conflict (user_id, dedupe_key) do nothing;
end $$;
REVOKE EXECUTE ON FUNCTION public.enqueue_notification(uuid, uuid, text, text, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_notification(uuid, uuid, text, text, text, text, text) TO service_role;

-- Marks the caller's own notices as read (all of them when no list is given).
CREATE OR REPLACE FUNCTION public.mark_notifications_read(_ids uuid[] DEFAULT NULL) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'Inicia sesión'; end if;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (_ids is null or id = any(_ids));
  get diagnostics n = row_count; return n;
end $$;
REVOKE EXECUTE ON FUNCTION public.mark_notifications_read(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mark_notifications_read(uuid[]) TO authenticated;

-- One audience rule for event notices: the gym's active members, or every active member for community events.
CREATE OR REPLACE FUNCTION public.event_notice_recipients(_scope text, _tenant uuid) RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select distinct m.user_id from public.tenant_members m
  where m.status = 'active' and (_scope = 'community' or (_scope = 'box' and m.tenant_id = _tenant))
$$;
REVOKE EXECUTE ON FUNCTION public.event_notice_recipients(text, uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.event_notice_recipients(text, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.notify_event_published() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare u uuid;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') and new.starts_at > now() then
    for u in select public.event_notice_recipients(new.scope, new.tenant_id) loop
      perform public.enqueue_notification(u, new.tenant_id, 'event_new', 'Nuevo evento: ' || new.title,
        'El ' || to_char(new.starts_at at time zone 'Europe/Madrid', 'DD/MM') || coalesce(' en ' || nullif(trim(new.location), ''), '') || '. Mira los detalles y apúntate.',
        '/events/' || new.id, 'evnew:' || new.id);
    end loop;
  end if;
  return new;
end $$;

-- Cancelled class: tells the people going and the coach (unless the coach cancelled it).
CREATE OR REPLACE FUNCTION public.notify_class_cancelled() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare e record; stamp text := to_char(now(), 'YYYYMMDDHH24MI');
  whenlabel text := to_char(new.starts_at at time zone 'Europe/Madrid', 'DD/MM "a las" HH24:MI');
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' and new.starts_at > now() then
    for e in select user_id from public.class_enrollments where class_id = new.id and status in ('booked','waitlist') and intent = 'going' loop
      perform public.enqueue_notification(e.user_id, new.tenant_id, 'class_cancelled', 'Clase cancelada',
        new.title || ' del ' || whenlabel || ' se ha cancelado.' || coalesce(' ' || new.cancelled_reason || '.', ''),
        '/class/' || new.id, 'cancel:' || new.id || ':' || stamp);
    end loop;
    if new.coach_id is not null and new.coach_id is distinct from auth.uid() then
      perform public.enqueue_notification(new.coach_id, new.tenant_id, 'class_cancelled', 'Tu clase se ha cancelado',
        'La clase que impartes, ' || new.title || ' del ' || whenlabel || ', se ha cancelado.' || coalesce(' ' || new.cancelled_reason || '.', ''),
        '/class/' || new.id, 'cancelc:' || new.id || ':' || stamp);
    end if;
  end if;
  return new;
end $$;

-- Someone leaves a class in its last two hours: tells the coach, without naming the person.
CREATE OR REPLACE FUNCTION public.notify_late_dropout() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare c public.classes; n integer;
begin
  if old.status <> 'booked' or old.intent <> 'going' then return null; end if;
  if tg_op = 'UPDATE' and new.status = 'booked' and new.intent = 'going' then return null; end if;
  select * into c from public.classes where id = old.class_id;
  if not found or c.status <> 'scheduled' or c.coach_id is null or c.coach_id = old.user_id
     or c.starts_at <= now() or c.starts_at > now() + interval '2 hours' then return null; end if;
  select count(*) into n from public.class_enrollments where class_id = c.id and status = 'booked' and intent = 'going';
  perform public.enqueue_notification(c.coach_id, c.tenant_id, 'late_dropout', 'Baja de última hora',
    'Una persona se ha dado de baja de ' || c.title || ' de las ' || to_char(c.starts_at at time zone 'Europe/Madrid', 'HH24:MI')
    || '. ' || case when n = 1 then 'Queda 1 persona apuntada.' else 'Quedan ' || n || ' personas apuntadas.' end,
    '/class/' || c.id, 'drop:' || c.id || ':' || old.user_id);
  return null;
end $$;
REVOKE EXECUTE ON FUNCTION public.notify_late_dropout() FROM public, anon, authenticated;
CREATE TRIGGER class_enrollments_notify_dropout AFTER DELETE OR UPDATE OF status, intent ON public.class_enrollments
  FOR EACH ROW EXECUTE FUNCTION public.notify_late_dropout();

-- Timed notices; safe to run often (each notice is stored once).
CREATE OR REPLACE FUNCTION public.enqueue_due_notifications() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare r record; local_now timestamp := now() at time zone 'Europe/Madrid'; week_start timestamptz;
begin
  delete from public.notifications where created_at < now() - interval '30 days';

  -- Reminder one hour before, for people going
  for r in select c.id, c.tenant_id, c.title, c.starts_at, e.user_id from public.classes c
      join public.class_enrollments e on e.class_id = c.id and e.status = 'booked' and e.intent = 'going'
      where c.status = 'scheduled' and c.starts_at > now() and c.starts_at <= now() + interval '60 minutes' loop
    perform public.enqueue_notification(r.user_id, r.tenant_id, 'class_reminder', 'Tu clase empieza pronto',
      r.title || ' a las ' || to_char(r.starts_at at time zone 'Europe/Madrid', 'HH24:MI') || '. ¡Te esperamos!', '/class/' || r.id, 'rem:' || r.id);
  end loop;

  -- Reminder one hour before, for the coach
  for r in select c.id, c.tenant_id, c.title, c.starts_at, c.coach_id,
        (select count(*) from public.class_enrollments x where x.class_id = c.id and x.status = 'booked' and x.intent = 'going') as going
      from public.classes c
      where c.coach_id is not null and c.status = 'scheduled' and c.starts_at > now() and c.starts_at <= now() + interval '60 minutes' loop
    perform public.enqueue_notification(r.coach_id, r.tenant_id, 'class_reminder', 'Das clase pronto',
      r.title || ' a las ' || to_char(r.starts_at at time zone 'Europe/Madrid', 'HH24:MI') || '. '
      || case when r.going = 1 then 'Hay 1 persona apuntada.' else 'Hay ' || r.going || ' personas apuntadas.' end,
      '/class/' || r.id, 'remc:' || r.id);
  end loop;

  -- At risk: two hours before the automatic cancellation deadline, for people going
  for r in select c.id, c.tenant_id, c.title, c.starts_at, c.cancel_hours_before, e.user_id,
        c.min_attendees - (select count(*) from public.class_enrollments x where x.class_id = c.id and x.status = 'booked' and x.intent = 'going') as missing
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

  -- At risk, for the coach (also when nobody has signed up)
  for r in select c.id, c.tenant_id, c.title, c.starts_at, c.cancel_hours_before, c.coach_id,
        c.min_attendees - (select count(*) from public.class_enrollments x where x.class_id = c.id and x.status = 'booked' and x.intent = 'going') as missing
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

  -- Scheduled WOD notices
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

  -- Weekly summary: Sundays from 19:00 (Spanish time)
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

  -- Events closing: 5 days and 24 hours before, only for people not signed up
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
end $$;
REVOKE EXECUTE ON FUNCTION public.enqueue_due_notifications() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_due_notifications() TO service_role;