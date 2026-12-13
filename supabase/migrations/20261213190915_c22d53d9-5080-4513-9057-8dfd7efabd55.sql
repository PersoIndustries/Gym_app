CREATE OR REPLACE FUNCTION public.validate_notification_prefs() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
begin
 if not (new.disabled <@ array['class_reminder','waitlist_promoted','class_cancelled','class_at_risk','weekly_digest','event_new','event_closing','wod_published','announcement','late_dropout','class_done','class_notice']) then raise exception 'Aviso desconocido'; end if;
 return new;
end $function$;
CREATE OR REPLACE FUNCTION public.notify_class(_class uuid, _message text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare c public.classes; e record; n integer := 0;
 msg text := trim(regexp_replace(coalesce(_message,''),'\s+',' ','g'));
 stamp text := to_char(clock_timestamp(),'YYYYMMDDHH24MISS');
begin
 select * into c from public.classes where id=_class for update;
 if not found or auth.uid() is null or not (public.can_manage_class(_class,'wod') or public.can_manage_class(_class,'edit')) then raise exception 'No tienes permiso para avisar de esta clase'; end if;
 if c.status='cancelled' or c.ends_at<=now() then raise exception 'La clase ya no admite avisos'; end if;
 if char_length(msg)<5 or char_length(msg)>200 then raise exception 'El mensaje debe tener entre 5 y 200 caracteres'; end if;
 if exists(select 1 from public.notifications where kind='class_notice' and url='/class/'||_class and created_at>now()-interval '30 seconds') then raise exception 'Espera unos segundos antes de enviar otro aviso'; end if;
 for e in select user_id from public.class_enrollments where class_id=_class and status in ('booked','waitlist') and intent='going' loop
 perform public.enqueue_notification(e.user_id,c.tenant_id,'class_notice','Aviso: '||c.title||' ('||to_char(c.starts_at at time zone 'Europe/Madrid','DD/MM HH24:MI')||')',msg,'/class/'||c.id,'cnote:'||c.id||':'||stamp);
 n:=n+1;
 end loop;
 return n;
end $function$;
COMMENT ON FUNCTION public.notify_class(uuid,text) IS 'Authenticated staff RPC: locks class, verifies caller through can_manage_class (edit/wod), restricts class state and audience, validates message length and rate. SECURITY DEFINER is intentional to enqueue other users notices without granting direct notification writes.';
REVOKE ALL ON FUNCTION public.notify_class(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.notify_class(uuid,text) TO authenticated, service_role;