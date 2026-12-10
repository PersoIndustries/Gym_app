CREATE OR REPLACE FUNCTION public.validate_notification_prefs()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
begin
  if not (new.disabled <@ array['class_reminder','waitlist_promoted','class_cancelled','class_at_risk','weekly_digest','event_new','event_closing','wod_published','announcement','late_dropout','class_done']) then
    raise exception 'Aviso desconocido'; end if;
  return new;
end $function$;

-- "Good job" notice once a class has ended, for people who were signed up and not marked absent.
CREATE OR REPLACE FUNCTION public.enqueue_class_done_notices()
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare r record;
begin
  for r in select c.id, c.tenant_id, c.title, e.user_id,
        coalesce((select s.photo_finish_enabled from public.tenant_settings s where s.tenant_id = c.tenant_id), true) as photo
      from public.classes c
      join public.class_enrollments e on e.class_id = c.id and e.status = 'booked' and e.intent = 'going' and e.attended is distinct from false
      where c.status <> 'cancelled' and c.ends_at <= now() and c.ends_at > now() - interval '3 hours' loop
    perform public.enqueue_notification(r.user_id, r.tenant_id, 'class_done', '¡Buen trabajo!',
      'Has terminado ' || r.title || '. ' || case when r.photo then 'Hazte tu foto finish y compártela.' else '¡Nos vemos en la próxima!' end,
      '/class/' || r.id || case when r.photo then '#foto' else '' end, 'done:' || r.id);
  end loop;
end $function$;

REVOKE ALL ON FUNCTION public.enqueue_class_done_notices() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_class_done_notices() TO service_role;