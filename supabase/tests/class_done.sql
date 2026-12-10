-- End-of-class "good job" notice; the final exception rolls back all fixtures.
-- Expected: CLASS_DONE_OK: 9 checks.
DO $test$
DECLARE
  ta uuid := gen_random_uuid(); tb uuid := gen_random_uuid(); pa uuid; pb uuid;
  a1 uuid := gen_random_uuid(); a2 uuid := gen_random_uuid(); a3 uuid := gen_random_uuid(); b1 uuid := gen_random_uuid();
  done uuid := gen_random_uuid(); cancelled uuid := gen_random_uuid(); old uuid := gen_random_uuid(); running uuid := gen_random_uuid(); nophoto uuid := gen_random_uuid();
  n integer; checks integer := 0;
BEGIN
  INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
    (a1,a1||'@done.test','{}','authenticated','authenticated'),(a2,a2||'@done.test','{}','authenticated','authenticated'),
    (a3,a3||'@done.test','{}','authenticated','authenticated'),(b1,b1||'@done.test','{}','authenticated','authenticated');
  INSERT INTO public.tenants(id,name,slug) VALUES (ta,'Done A','done-'||ta),(tb,'Done B','done-'||tb);
  INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES (ta,a1,'athlete'),(ta,a2,'athlete'),(ta,a3,'athlete'),(tb,b1,'athlete');
  INSERT INTO public.membership_plans(tenant_id,name) VALUES(ta,'Done plan') RETURNING id INTO pa;
  INSERT INTO public.membership_plans(tenant_id,name) VALUES(tb,'Done plan B') RETURNING id INTO pb;
  INSERT INTO public.user_memberships(tenant_id,user_id,plan_id) VALUES(ta,a1,pa),(ta,a2,pa),(ta,a3,pa),(tb,b1,pb);
  INSERT INTO public.tenant_settings(tenant_id,photo_finish_enabled) VALUES (tb,false)
    ON CONFLICT (tenant_id) DO UPDATE SET photo_finish_enabled=false;
  -- classes are created in the future (bookings need that) and moved to the past afterwards
  INSERT INTO public.classes(id,tenant_id,title,starts_at,ends_at,capacity,min_attendees,cancel_hours_before,status) VALUES
    (done,ta,'Done WOD',now()+interval '1 day',now()+interval '25 hours',10,0,2,'scheduled'),
    (cancelled,ta,'Done Cancelled',now()+interval '1 day',now()+interval '25 hours',10,0,2,'scheduled'),
    (old,ta,'Done Old',now()+interval '1 day',now()+interval '25 hours',10,0,2,'scheduled'),
    (running,ta,'Done Running',now()+interval '1 day',now()+interval '25 hours',10,0,2,'scheduled'),
    (nophoto,tb,'Done Yoga',now()+interval '1 day',now()+interval '25 hours',10,0,2,'scheduled');
  INSERT INTO public.class_enrollments(tenant_id,class_id,user_id,status,intent) VALUES
    (ta,done,a1,'booked','going'),(ta,done,a2,'booked','going'),(ta,done,a3,'booked','not_going'),
    (ta,cancelled,a1,'booked','going'),(ta,old,a1,'booked','going'),(ta,running,a1,'booked','going'),(tb,nophoto,b1,'booked','going');
  UPDATE public.class_enrollments SET attended=false WHERE class_id=done AND user_id=a2;
  UPDATE public.classes SET starts_at=now()-interval '70 minutes', ends_at=now()-interval '10 minutes' WHERE id IN (done,cancelled,nophoto);
  UPDATE public.classes SET status='cancelled' WHERE id=cancelled;
  UPDATE public.classes SET starts_at=now()-interval '6 hours', ends_at=now()-interval '5 hours' WHERE id=old;
  UPDATE public.classes SET starts_at=now()-interval '30 minutes', ends_at=now()+interval '30 minutes' WHERE id=running;
  UPDATE public.notification_prefs SET disabled='{}' WHERE user_id IN (a1,a2,a3,b1);

  PERFORM public.enqueue_class_done_notices();
  -- 1-2 the attendee gets it once, pointing at the photo finish
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=a1 AND dedupe_key='done:'||done AND kind='class_done' AND title='¡Buen trabajo!' AND url='/class/'||done||'#foto' AND read_at IS NULL;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL attendee notice %', n; END IF; checks:=checks+1;
  PERFORM public.enqueue_class_done_notices();
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=a1 AND dedupe_key='done:'||done;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL duplicated %', n; END IF; checks:=checks+1;
  -- 3-4 not for someone marked absent, nor for someone who said they were not going
  IF EXISTS(SELECT 1 FROM public.notifications WHERE user_id=a2 AND kind='class_done') THEN RAISE EXCEPTION 'FAIL absent notified'; END IF; checks:=checks+1;
  IF EXISTS(SELECT 1 FROM public.notifications WHERE user_id=a3 AND kind='class_done') THEN RAISE EXCEPTION 'FAIL not-going notified'; END IF; checks:=checks+1;
  -- 5-7 not for cancelled, long-finished or still-running classes
  IF EXISTS(SELECT 1 FROM public.notifications WHERE dedupe_key='done:'||cancelled) THEN RAISE EXCEPTION 'FAIL cancelled notified'; END IF; checks:=checks+1;
  IF EXISTS(SELECT 1 FROM public.notifications WHERE dedupe_key='done:'||old) THEN RAISE EXCEPTION 'FAIL old notified'; END IF; checks:=checks+1;
  IF EXISTS(SELECT 1 FROM public.notifications WHERE dedupe_key='done:'||running) THEN RAISE EXCEPTION 'FAIL running notified'; END IF; checks:=checks+1;
  -- 8 a gym with photo finish off gets no photo link
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=b1 AND dedupe_key='done:'||nophoto AND url='/class/'||nophoto AND body NOT LIKE '%foto%';
  IF n<>1 THEN RAISE EXCEPTION 'FAIL photo-off notice %', n; END IF; checks:=checks+1;
  -- 9 people can mute it
  INSERT INTO public.notification_prefs(user_id,disabled) VALUES (a1,ARRAY['class_done']) ON CONFLICT (user_id) DO UPDATE SET disabled=ARRAY['class_done'];
  DELETE FROM public.notifications WHERE user_id=a1 AND dedupe_key='done:'||done;
  PERFORM public.enqueue_class_done_notices();
  IF EXISTS(SELECT 1 FROM public.notifications WHERE user_id=a1 AND kind='class_done') THEN RAISE EXCEPTION 'FAIL muted notified'; END IF; checks:=checks+1;
  RAISE EXCEPTION 'CLASS_DONE_OK: % checks', checks;
END $test$;
