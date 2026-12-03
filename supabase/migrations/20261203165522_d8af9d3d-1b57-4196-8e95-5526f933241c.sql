CREATE TABLE public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_subscriptions_user_idx ON public.push_subscriptions (user_id);
GRANT SELECT, DELETE ON public.push_subscriptions TO authenticated;
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own push subscriptions select" ON public.push_subscriptions FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Own push subscriptions delete" ON public.push_subscriptions FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);
CREATE TRIGGER push_subscriptions_updated BEFORE UPDATE ON public.push_subscriptions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.notification_prefs (
  user_id uuid PRIMARY KEY,
  disabled text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.notification_prefs TO authenticated;
GRANT ALL ON public.notification_prefs TO service_role;
ALTER TABLE public.notification_prefs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own notification prefs select" ON public.notification_prefs FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Own notification prefs insert" ON public.notification_prefs FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Own notification prefs update" ON public.notification_prefs FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE TRIGGER notification_prefs_updated BEFORE UPDATE ON public.notification_prefs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.validate_notification_prefs() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
begin
  if not (new.disabled <@ array['class_reminder','waitlist_promoted','class_cancelled','class_at_risk','weekly_digest','event_new','event_closing','wod_published']) then
    raise exception 'Aviso desconocido'; end if;
  return new;
end $$;
CREATE TRIGGER notification_prefs_validate BEFORE INSERT OR UPDATE ON public.notification_prefs FOR EACH ROW EXECUTE FUNCTION public.validate_notification_prefs();

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  kind text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  url text NOT NULL DEFAULT '/dashboard',
  dedupe_key text NOT NULL,
  claimed_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, dedupe_key)
);
CREATE INDEX notifications_pending_idx ON public.notifications (created_at) WHERE sent_at IS NULL;
GRANT SELECT ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own notifications select" ON public.notifications FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE TRIGGER notifications_updated BEFORE UPDATE ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.classes ADD COLUMN notify_wod_at timestamptz, ADD COLUMN wod_notified_at timestamptz;

-- Registers this device for the signed-in user (a shared device moves to the last user).
CREATE OR REPLACE FUNCTION public.save_push_subscription(_endpoint text, _p256dh text, _auth text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if auth.uid() is null then raise exception 'No autorizado'; end if;
  if _endpoint !~ '^https://' or length(_endpoint) > 1000 or length(_p256dh) > 200 or length(_auth) > 100 then raise exception 'Suscripción inválida'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (auth.uid(), _endpoint, _p256dh, _auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;
REVOKE EXECUTE ON FUNCTION public.save_push_subscription(text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text) TO authenticated;

-- Internal: queues one notice unless the user turned that kind off or has no device.
CREATE OR REPLACE FUNCTION public.enqueue_notification(_user uuid, _tenant uuid, _kind text, _title text, _body text, _url text, _key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
begin
  if _user is null then return; end if;
  if not exists (select 1 from public.push_subscriptions s where s.user_id = _user) then return; end if;
  if exists (select 1 from public.notification_prefs p where p.user_id = _user and _kind = any(p.disabled)) then return; end if;
  insert into public.notifications (user_id, tenant_id, kind, title, body, url, dedupe_key)
  values (_user, _tenant, _kind, _title, _body, _url, _key) on conflict (user_id, dedupe_key) do nothing;
end $$;
REVOKE EXECUTE ON FUNCTION public.enqueue_notification(uuid, uuid, text, text, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_notification(uuid, uuid, text, text, text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.notify_waitlist_promoted() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare c public.classes;
begin
  if old.status = 'waitlist' and new.status = 'booked' then
    select * into c from public.classes where id = new.class_id;
    if c.starts_at > now() then
      perform public.enqueue_notification(new.user_id, c.tenant_id, 'waitlist_promoted', '¡Tienes plaza!',
        'Se ha liberado un hueco en ' || c.title || ' (' || to_char(c.starts_at at time zone 'Europe/Madrid', 'DD/MM HH24:MI') || '). Ya estás dentro.',
        '/class/' || c.id, 'wl:' || c.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
    end if;
  end if;
  return new;
end $$;
CREATE TRIGGER class_enrollments_notify_promoted AFTER UPDATE OF status ON public.class_enrollments FOR EACH ROW EXECUTE FUNCTION public.notify_waitlist_promoted();

CREATE OR REPLACE FUNCTION public.notify_class_cancelled() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare e record;
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' and new.starts_at > now() then
    for e in select user_id from public.class_enrollments where class_id = new.id and status in ('booked','waitlist') and intent = 'going' loop
      perform public.enqueue_notification(e.user_id, new.tenant_id, 'class_cancelled', 'Clase cancelada',
        new.title || ' del ' || to_char(new.starts_at at time zone 'Europe/Madrid', 'DD/MM "a las" HH24:MI') || ' se ha cancelado.' || coalesce(' ' || new.cancelled_reason || '.', ''),
        '/class/' || new.id, 'cancel:' || new.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
    end loop;
  end if;
  return new;
end $$;
CREATE TRIGGER classes_notify_cancelled AFTER UPDATE OF status ON public.classes FOR EACH ROW EXECUTE FUNCTION public.notify_class_cancelled();

CREATE OR REPLACE FUNCTION public.notify_event_published() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare u record;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') and new.starts_at > now() then
    for u in
      select m.user_id from public.tenant_members m where new.scope = 'box' and m.tenant_id = new.tenant_id and m.status = 'active'
      union
      select distinct s.user_id from public.push_subscriptions s where new.scope = 'community'
    loop
      perform public.enqueue_notification(u.user_id, new.tenant_id, 'event_new', 'Nuevo evento: ' || new.title,
        'El ' || to_char(new.starts_at at time zone 'Europe/Madrid', 'DD/MM') || coalesce(' en ' || nullif(trim(new.location), ''), '') || '. Mira los detalles y apúntate.',
        '/events/' || new.id, 'evnew:' || new.id);
    end loop;
  end if;
  return new;
end $$;
CREATE TRIGGER community_events_notify_published AFTER INSERT OR UPDATE OF status ON public.community_events FOR EACH ROW EXECUTE FUNCTION public.notify_event_published();

-- Coach/admin WOD notice: now (null or past time) or scheduled.
CREATE OR REPLACE FUNCTION public.notify_wod(_class uuid, _at timestamptz) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare c public.classes; e record; n integer := 0;
begin
  if auth.uid() is null or not public.can_manage_class(_class, 'wod') then raise exception 'No tienes permiso para avisar de esta clase'; end if;
  select * into c from public.classes where id = _class;
  if c.status = 'cancelled' or c.starts_at <= now() then raise exception 'La clase ya no admite avisos'; end if;
  if _at is not null and _at > now() then
    if _at >= c.starts_at then raise exception 'El aviso debe ser anterior a la clase'; end if;
    update public.classes set notify_wod_at = _at, wod_notified_at = null where id = _class;
    return 0;
  end if;
  for e in select user_id from public.class_enrollments where class_id = _class and status = 'booked' and intent = 'going' loop
    perform public.enqueue_notification(e.user_id, c.tenant_id, 'wod_published', 'Entreno publicado',
      'Ya puedes ver lo que toca en ' || c.title || ' (' || to_char(c.starts_at at time zone 'Europe/Madrid', 'DD/MM HH24:MI') || ').',
      '/class/' || c.id, 'wod:' || c.id || ':' || to_char(now(), 'YYYYMMDDHH24MI'));
    n := n + 1;
  end loop;
  update public.classes set notify_wod_at = null, wod_notified_at = now() where id = _class;
  return n;
end $$;
REVOKE EXECUTE ON FUNCTION public.notify_wod(uuid, timestamptz) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.notify_wod(uuid, timestamptz) TO authenticated;

-- Timed notices; safe to run often (each notice is queued once).
CREATE OR REPLACE FUNCTION public.enqueue_due_notifications() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare r record; local_now timestamp := now() at time zone 'Europe/Madrid'; week_start timestamptz;
begin
  delete from public.notifications where created_at < now() - interval '30 days';

  -- Reminder one hour before
  for r in select c.id, c.tenant_id, c.title, c.starts_at, e.user_id from public.classes c
      join public.class_enrollments e on e.class_id = c.id and e.status = 'booked' and e.intent = 'going'
      where c.status = 'scheduled' and c.starts_at > now() and c.starts_at <= now() + interval '60 minutes' loop
    perform public.enqueue_notification(r.user_id, r.tenant_id, 'class_reminder', 'Tu clase empieza pronto',
      r.title || ' a las ' || to_char(r.starts_at at time zone 'Europe/Madrid', 'HH24:MI') || '. ¡Te esperamos!', '/class/' || r.id, 'rem:' || r.id);
  end loop;

  -- At risk: two hours before the automatic cancellation deadline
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
      join lateral (
        select m.user_id from public.tenant_members m where ev.scope = 'box' and m.tenant_id = ev.tenant_id and m.status = 'active'
        union
        select distinct s.user_id from public.push_subscriptions s where ev.scope = 'community'
      ) u on true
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

-- Hands out pending notices once, even with two senders running.
CREATE OR REPLACE FUNCTION public.claim_notifications(_limit integer) RETURNS SETOF public.notifications
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  update public.notifications n set claimed_at = now()
  where n.id in (select id from public.notifications where sent_at is null and created_at > now() - interval '6 hours'
      and (claimed_at is null or claimed_at < now() - interval '5 minutes') order by created_at limit least(greatest(_limit, 1), 300) for update skip locked)
  returning n.*
$$;
REVOKE EXECUTE ON FUNCTION public.claim_notifications(integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_notifications(integer) TO service_role;