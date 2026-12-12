-- Teacher's own notice to a class and class deletion; the final exception rolls back all fixtures.
-- Expected: CLASS_NOTICES_OK: 14 checks.
DO $test$
DECLARE
  ta uuid := gen_random_uuid(); tb uuid := gen_random_uuid(); pa uuid;
  adm uuid := gen_random_uuid(); co uuid := gen_random_uuid(); a1 uuid := gen_random_uuid(); a2 uuid := gen_random_uuid(); a3 uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  k1 uuid := gen_random_uuid(); k2 uuid := gen_random_uuid(); past uuid := gen_random_uuid(); gone uuid := gen_random_uuid();
  n integer; checks integer := 0; failed boolean;
BEGIN
  INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role)
    SELECT u, u||'@cnote.test','{}','authenticated','authenticated' FROM unnest(ARRAY[adm,co,a1,a2,a3,b]) u;
  INSERT INTO public.tenants(id,name,slug) VALUES (ta,'Note A','note-'||ta),(tb,'Note B','note-'||tb);
  INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES (ta,adm,'admin'),(ta,co,'coach'),(ta,a1,'athlete'),(ta,a2,'athlete'),(ta,a3,'athlete'),(tb,b,'admin');
  INSERT INTO public.membership_plans(tenant_id,name) VALUES(ta,'Note plan') RETURNING id INTO pa;
  INSERT INTO public.user_memberships(tenant_id,user_id,plan_id) VALUES(ta,a1,pa),(ta,a2,pa),(ta,a3,pa);
  INSERT INTO public.classes(id,tenant_id,title,coach_id,starts_at,ends_at,capacity,min_attendees,cancel_hours_before,status) VALUES
    (k1,ta,'Note WOD',co,now()+interval '1 day',now()+interval '25 hours',10,0,2,'scheduled'),
    (k2,ta,'Note Two',co,now()+interval '1 day',now()+interval '25 hours',10,0,2,'scheduled'),
    (past,ta,'Note Past',co,now()+interval '1 day',now()+interval '25 hours',10,0,2,'scheduled'),
    (gone,ta,'Note Gone',co,now()+interval '1 day',now()+interval '25 hours',10,0,2,'scheduled');
  INSERT INTO public.class_enrollments(tenant_id,class_id,user_id,status,intent) VALUES
    (ta,k1,a1,'booked','going'),(ta,k1,a2,'waitlist','going'),(ta,k1,a3,'booked','not_going'),
    (ta,k2,a1,'booked','going'),(ta,past,a1,'booked','going'),(ta,gone,a1,'booked','going');
  UPDATE public.classes SET starts_at=now()-interval '3 hours', ends_at=now()-interval '2 hours' WHERE id=past;
  DELETE FROM public.notifications WHERE user_id IN (adm,co,a1,a2,a3,b);

  -- 1 an athlete cannot notify a class
  PERFORM set_config('request.jwt.claims',json_build_object('sub',a1,'role','authenticated')::text,true);
  failed:=false; BEGIN PERFORM public.notify_class(k1,'Hoy en la sala 2'); EXCEPTION WHEN OTHERS THEN failed := SQLERRM LIKE '%permiso%'; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL athlete notified'; END IF; checks:=checks+1;
  -- 2 nor an admin of another gym
  PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
  failed:=false; BEGIN PERFORM public.notify_class(k1,'Hoy en la sala 2'); EXCEPTION WHEN OTHERS THEN failed := SQLERRM LIKE '%permiso%'; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL other gym notified'; END IF; checks:=checks+1;
  -- 3 the message length is enforced after collapsing spaces
  PERFORM set_config('request.jwt.claims',json_build_object('sub',co,'role','authenticated')::text,true);
  failed:=false; BEGIN PERFORM public.notify_class(k1,'  a     b '); EXCEPTION WHEN OTHERS THEN failed := SQLERRM LIKE '%entre 5 y 200%'; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL short message'; END IF; checks:=checks+1;
  failed:=false; BEGIN PERFORM public.notify_class(k1,repeat('x',201)); EXCEPTION WHEN OTHERS THEN failed := SQLERRM LIKE '%entre 5 y 200%'; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL long message'; END IF; checks:=checks+1;
  -- 5-6 the teacher reaches people with a spot and on the waitlist, not those who said no
  n := public.notify_class(k1,'Hoy   entrenamos en la sala 2');
  IF n<>2 THEN RAISE EXCEPTION 'FAIL audience %', n; END IF; checks:=checks+1;
  SELECT count(*) INTO n FROM public.notifications WHERE kind='class_notice' AND url='/class/'||k1 AND body='Hoy entrenamos en la sala 2' AND title LIKE 'Aviso: Note WOD (%' AND user_id IN (a1,a2);
  IF n<>2 OR EXISTS(SELECT 1 FROM public.notifications WHERE kind='class_notice' AND user_id=a3) THEN RAISE EXCEPTION 'FAIL recipients %', n; END IF; checks:=checks+1;
  -- 7 no second notice right away
  failed:=false; BEGIN PERFORM public.notify_class(k1,'Otro aviso seguido'); EXCEPTION WHEN OTHERS THEN failed := SQLERRM LIKE '%Espera%'; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL no brake'; END IF; checks:=checks+1;
  -- 8 a finished class takes no notices
  failed:=false; BEGIN PERFORM public.notify_class(past,'Aviso tardío'); EXCEPTION WHEN OTHERS THEN failed := SQLERRM LIKE '%ya no admite%'; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL past notified'; END IF; checks:=checks+1;
  -- 9 people can mute it
  INSERT INTO public.notification_prefs(user_id,disabled) VALUES (a1,ARRAY['class_notice']) ON CONFLICT (user_id) DO UPDATE SET disabled=ARRAY['class_notice'];
  PERFORM public.notify_class(k2,'Trae cuerda de saltar');
  IF EXISTS(SELECT 1 FROM public.notifications WHERE kind='class_notice' AND url='/class/'||k2) THEN RAISE EXCEPTION 'FAIL muted notified'; END IF; checks:=checks+1;

  -- 10 an athlete cannot delete a class
  PERFORM set_config('request.jwt.claims',json_build_object('sub',a2,'role','authenticated')::text,true);
  EXECUTE 'set local role authenticated';
  DELETE FROM public.classes WHERE id=k1;
  EXECUTE 'reset role';
  IF NOT EXISTS(SELECT 1 FROM public.classes WHERE id=k1) THEN RAISE EXCEPTION 'FAIL athlete deleted'; END IF; checks:=checks+1;
  -- 11 a teacher without the create/delete permission cannot either
  INSERT INTO public.tenant_settings(tenant_id,coach_permissions) VALUES (ta,ARRAY['wod.manage_any']) ON CONFLICT (tenant_id) DO UPDATE SET coach_permissions=ARRAY['wod.manage_any'];
  PERFORM set_config('request.jwt.claims',json_build_object('sub',co,'role','authenticated')::text,true);
  EXECUTE 'set local role authenticated';
  DELETE FROM public.classes WHERE id=k1;
  EXECUTE 'reset role';
  IF NOT EXISTS(SELECT 1 FROM public.classes WHERE id=k1) THEN RAISE EXCEPTION 'FAIL coach without permission deleted'; END IF;
  failed:=false; BEGIN DELETE FROM public.classes WHERE id=k1; EXCEPTION WHEN OTHERS THEN failed := SQLERRM LIKE '%permiso para eliminar%'; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL trigger let coach delete'; END IF; checks:=checks+1;
  -- 12-13 the admin deletes an upcoming class: bookings go, people and teacher are told, old links are withdrawn
  PERFORM set_config('request.jwt.claims',json_build_object('sub',adm,'role','authenticated')::text,true);
  EXECUTE 'set local role authenticated';
  DELETE FROM public.classes WHERE id=k1;
  EXECUTE 'reset role';
  IF EXISTS(SELECT 1 FROM public.classes WHERE id=k1) OR EXISTS(SELECT 1 FROM public.class_enrollments WHERE class_id=k1) OR EXISTS(SELECT 1 FROM public.notifications WHERE url LIKE '/class/'||k1||'%') THEN RAISE EXCEPTION 'FAIL delete left traces'; END IF; checks:=checks+1;
  SELECT count(*) INTO n FROM public.notifications WHERE dedupe_key IN ('del:'||k1,'delc:'||k1) AND kind='class_cancelled' AND url='/calendar' AND ((user_id=a2 AND title='Clase eliminada') OR (user_id=co AND title='Tu clase se ha eliminado') OR (user_id=a1 AND title='Clase eliminada'));
  IF n<>3 OR EXISTS(SELECT 1 FROM public.notifications WHERE dedupe_key='del:'||k1 AND user_id=a3) THEN RAISE EXCEPTION 'FAIL delete notices %', n; END IF; checks:=checks+1;
  -- 14 deleting a finished class tells nobody
  PERFORM set_config('request.jwt.claims',json_build_object('sub',adm,'role','authenticated')::text,true);
  DELETE FROM public.classes WHERE id=past;
  IF EXISTS(SELECT 1 FROM public.classes WHERE id=past) OR EXISTS(SELECT 1 FROM public.notifications WHERE dedupe_key IN ('del:'||past,'delc:'||past)) THEN RAISE EXCEPTION 'FAIL past delete notified'; END IF; checks:=checks+1;
  RAISE EXCEPTION 'CLASS_NOTICES_OK: % checks', checks;
END $test$;
