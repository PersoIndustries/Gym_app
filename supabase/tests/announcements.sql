-- Final exception rolls back fixtures; expected ANNOUNCEMENTS_OK.
DO $test$
DECLARE
 ta uuid:=gen_random_uuid(); tb uuid:=gen_random_uuid();
 a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); m uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 ra uuid; rb uuid; act uuid; cls uuid; n integer; r jsonb; failed boolean; fid uuid;
BEGIN
 INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role)
 SELECT u,u||'@announce.test','{}','authenticated','authenticated' FROM unnest(ARRAY[a,c,m,b]) u;
 INSERT INTO public.tenants(id,name,slug) VALUES(ta,'Announce A','an-'||ta),(tb,'Announce B','an-'||tb);
 INSERT INTO public.tenant_settings(tenant_id) VALUES(ta),(tb);
 INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES(ta,a,'admin'),(ta,c,'coach'),(ta,m,'athlete'),(tb,b,'admin');
 INSERT INTO public.facilities(tenant_id,name,kind,internal,active) VALUES(ta,'Sala A','other',true,false) RETURNING id INTO ra;
 INSERT INTO public.facilities(tenant_id,name,kind,internal,active) VALUES(tb,'Sala B','other',true,false) RETURNING id INTO rb;
 INSERT INTO public.activity_types(tenant_id,name) VALUES(ta,'Yoga test') RETURNING id INTO act;
 INSERT INTO public.push_subscriptions(user_id,endpoint,p256dh,auth) VALUES(m,'https://fcm.googleapis.com/fcm/send/announce-'||m,'k','k');

 -- 1-3 Sala habitual por actividad
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 EXECUTE 'set local role authenticated';
 UPDATE public.activity_types SET facility_id=ra WHERE id=act; GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'FAIL admin cannot set usual room'; END IF;
 failed:=false; BEGIN UPDATE public.activity_types SET facility_id=rb WHERE id=act; EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL foreign room accepted'; END IF;
 INSERT INTO public.classes(tenant_id,title,activity_type_id,starts_at,ends_at,capacity,min_attendees,cancel_hours_before)
 VALUES(ta,'Suelta admin',act,now()+interval '2 days',now()+interval '2 days 1 hour',10,2,4) RETURNING id,facility_id INTO cls,fid;
 IF fid IS DISTINCT FROM ra THEN RAISE EXCEPTION 'FAIL class did not inherit usual room'; END IF;

 -- 4-5 Clase suelta: profesor sí, socio no
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'role','authenticated')::text,true);
 INSERT INTO public.classes(tenant_id,title,coach_id,starts_at,ends_at,capacity,min_attendees,cancel_hours_before)
 VALUES(ta,'Suelta profe',c,now()+interval '3 days',now()+interval '3 days 1 hour',10,2,4);
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true);
 failed:=false; BEGIN INSERT INTO public.classes(tenant_id,title,starts_at,ends_at,capacity,min_attendees,cancel_hours_before)
 VALUES(ta,'Suelta socio',now()+interval '3 days',now()+interval '3 days 1 hour',10,2,4); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL athlete created a class'; END IF;

 -- 6-8 Comunicados: solo admin, con texto válido
 failed:=false; BEGIN PERFORM public.send_announcement(ta,'Aviso socio','Mensaje de prueba'); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL athlete sent announcement'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'role','authenticated')::text,true);
 failed:=false; BEGIN PERFORM public.send_announcement(ta,'Aviso profe','Mensaje de prueba'); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL coach sent announcement'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
 failed:=false; BEGIN PERFORM public.send_announcement(ta,'Aviso ajeno','Mensaje de prueba'); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL foreign admin sent announcement'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 failed:=false; BEGIN PERFORM public.send_announcement(ta,'No','Mensaje de prueba'); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL short title accepted'; END IF;

 -- 9-12 Envío real, alcance y pausa entre envíos
 r:=public.send_announcement(ta,'Cierre el viernes','Cerramos a las 14:00 por mantenimiento.');
 IF (r->>'audience')::int<>2 THEN RAISE EXCEPTION 'FAIL audience: %',r; END IF;
 IF (r->>'reachable')::int<>1 THEN RAISE EXCEPTION 'FAIL reachable: %',r; END IF;
 failed:=false; BEGIN PERFORM public.send_announcement(ta,'Otro aviso','Segundo mensaje seguido.'); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL double send accepted'; END IF;
 failed:=false; BEGIN INSERT INTO public.gym_announcements(tenant_id,title,body) VALUES(ta,'Directo','Sin pasar por la función'); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL direct insert accepted'; END IF;

 -- 13-14 Lectura solo dentro del gimnasio
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM public.gym_announcements WHERE tenant_id=ta;
 IF n<>1 THEN RAISE EXCEPTION 'FAIL member cannot read announcement: %',n; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM public.gym_announcements WHERE tenant_id=ta;
 IF n<>0 THEN RAISE EXCEPTION 'FAIL foreign gym read announcement'; END IF;

 -- 15-16 Foto finish: activa por defecto, solo admin la cambia
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'role','authenticated')::text,true);
 UPDATE public.tenant_settings SET photo_finish_enabled=false WHERE tenant_id=ta; GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>0 THEN RAISE EXCEPTION 'FAIL coach changed photo finish'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 IF NOT (SELECT photo_finish_enabled FROM public.tenant_settings WHERE tenant_id=ta) THEN RAISE EXCEPTION 'FAIL photo finish not on by default'; END IF;
 UPDATE public.tenant_settings SET photo_finish_enabled=false WHERE tenant_id=ta; GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'FAIL admin cannot change photo finish'; END IF;

 -- 17-18 Aviso guardado para todos (campanita) y pendiente de envío solo para quien tiene dispositivo; se puede silenciar
 EXECUTE 'reset role';
 SELECT count(*) INTO n FROM public.notifications WHERE tenant_id=ta AND kind='announcement';
 IF n<>2 THEN RAISE EXCEPTION 'FAIL stored notices: %',n; END IF;
 SELECT count(*) INTO n FROM public.notifications WHERE tenant_id=ta AND kind='announcement' AND sent_at IS NULL;
 IF n<>1 THEN RAISE EXCEPTION 'FAIL queued notices: %',n; END IF;
 INSERT INTO public.notification_prefs(user_id,disabled) VALUES(m,array['announcement']);
 -- 19-25 Visibilidad: fecha al enviar, ocultar y volver a mostrar solo la administración
 SELECT id INTO fid FROM public.gym_announcements WHERE tenant_id=ta;
 IF (SELECT visible_until FROM public.gym_announcements WHERE id=fid) <> (((now() at time zone 'Europe/Madrid')::date + 8)::timestamp at time zone 'Europe/Madrid') THEN RAISE EXCEPTION 'FAIL default 7 days'; END IF;
 EXECUTE 'set local role authenticated';
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'role','authenticated')::text,true);
 failed:=false; BEGIN PERFORM public.set_announcement_visibility(fid,true); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL coach hid announcement'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
 failed:=false; BEGIN PERFORM public.set_announcement_visibility(fid,true); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL foreign admin hid announcement'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 PERFORM public.set_announcement_visibility(fid,true);
 SELECT count(*) INTO n FROM public.gym_announcements WHERE tenant_id=ta;
 IF n<>1 THEN RAISE EXCEPTION 'FAIL admin lost hidden announcement'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM public.gym_announcements WHERE tenant_id=ta;
 IF n<>0 THEN RAISE EXCEPTION 'FAIL member reads hidden announcement'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 PERFORM public.set_announcement_visibility(fid,false,(now() at time zone 'Europe/Madrid')::date);
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM public.gym_announcements WHERE tenant_id=ta;
 IF n<>1 THEN RAISE EXCEPTION 'FAIL coach cannot read visible announcement'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 failed:=false; BEGIN PERFORM public.set_announcement_visibility(fid,false,(now() at time zone 'Europe/Madrid')::date - 1); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL past date accepted'; END IF;
 failed:=false; BEGIN PERFORM public.set_announcement_visibility(fid,false,(now() at time zone 'Europe/Madrid')::date + 61); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL date beyond 60 days accepted'; END IF;
 EXECUTE 'reset role';
 UPDATE public.gym_announcements SET visible_until=now()-interval '1 minute' WHERE id=fid;
 EXECUTE 'set local role authenticated';
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM public.gym_announcements WHERE tenant_id=ta;
 IF n<>0 THEN RAISE EXCEPTION 'FAIL member reads expired announcement'; END IF;
 EXECUTE 'reset role';
 RAISE EXCEPTION 'ANNOUNCEMENTS_OK: 25 checks';
END $test$;
