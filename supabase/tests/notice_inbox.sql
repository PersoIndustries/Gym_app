-- Bell inbox and coach notices; the final exception rolls back all fixtures.
-- Expected: NOTICE_INBOX_OK: 21 checks.
DO $test$
DECLARE
  ta uuid := gen_random_uuid(); tb uuid := gen_random_uuid(); plan uuid;
  coach uuid := gen_random_uuid(); ath uuid := gen_random_uuid(); ath2 uuid := gen_random_uuid(); other uuid := gen_random_uuid();
  c1 uuid := gen_random_uuid(); c2 uuid := gen_random_uuid(); c3 uuid := gen_random_uuid(); ev uuid := gen_random_uuid();
  n integer; checks integer := 0;
BEGIN
  INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
    (coach,coach||'@bell.test','{}','authenticated','authenticated'),(ath,ath||'@bell.test','{}','authenticated','authenticated'),
    (ath2,ath2||'@bell.test','{}','authenticated','authenticated'),(other,other||'@bell.test','{}','authenticated','authenticated');
  INSERT INTO public.tenants(id,name,slug) VALUES (ta,'Bell A','bell-'||ta),(tb,'Bell B','bell-'||tb);
  INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES (ta,coach,'coach'),(ta,ath,'athlete'),(ta,ath2,'athlete'),(tb,other,'admin');
  INSERT INTO public.membership_plans(tenant_id,name) VALUES(ta,'Bell plan') RETURNING id INTO plan;
  INSERT INTO public.user_memberships(tenant_id,user_id,plan_id) VALUES(ta,ath,plan),(ta,ath2,plan);
  -- only ath2 has a phone registered
  INSERT INTO public.push_subscriptions(user_id,endpoint,p256dh,auth) VALUES (ath2,'https://fcm.googleapis.com/bell-'||ath2,'t','t');
  INSERT INTO public.classes(id,tenant_id,title,coach_id,starts_at,ends_at,capacity,min_attendees,cancel_hours_before,status) VALUES
    (c1,ta,'Bell WOD',coach,now()+interval '30 minutes',now()+interval '90 minutes',10,0,2,'scheduled'),
    (c2,ta,'Bell Risk',coach,now()+interval '5 hours',now()+interval '6 hours',10,3,4,'scheduled'),
    (c3,ta,'Bell Cancel',coach,now()+interval '2 days',now()+interval '2 days 1 hour',10,0,2,'scheduled');
  INSERT INTO public.class_enrollments(tenant_id,class_id,user_id,status,intent) VALUES
    (ta,c1,ath,'booked','going'),(ta,c1,ath2,'booked','going'),(ta,c3,ath,'booked','going');

  -- 1 notice kept for a person without any device, closed for push
  PERFORM public.enqueue_notification(ath,ta,'announcement','Hola','Hola a todos','/dashboard','bell-1');
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=ath AND dedupe_key='bell-1' AND sent_at IS NOT NULL AND read_at IS NULL;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL no-device notice not stored'; END IF; checks:=checks+1;
  -- 2 with a device it stays pending for the phone
  PERFORM public.enqueue_notification(ath2,ta,'announcement','Hola','Hola a todos','/dashboard','bell-1');
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=ath2 AND dedupe_key='bell-1' AND sent_at IS NULL;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL device notice not pending'; END IF; checks:=checks+1;
  -- 3 the sender never picks up notices of people without a device
  IF EXISTS(SELECT 1 FROM public.claim_notifications(300) q WHERE q.user_id=ath) THEN RAISE EXCEPTION 'FAIL claimed no-device notice'; END IF; checks:=checks+1;

  -- 4-6 timed notices: coach reminder, coach at-risk with nobody signed up, attendee reminder without device
  PERFORM public.enqueue_due_notifications();
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=coach AND dedupe_key='remc:'||c1 AND body LIKE '%2 personas%';
  IF n<>1 THEN RAISE EXCEPTION 'FAIL coach reminder'; END IF; checks:=checks+1;
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=coach AND dedupe_key='riskc:'||c2 AND kind='class_at_risk' AND body LIKE '%3 persona%';
  IF n<>1 THEN RAISE EXCEPTION 'FAIL coach at risk'; END IF; checks:=checks+1;
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=ath AND dedupe_key='rem:'||c1;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL attendee reminder without device'; END IF; checks:=checks+1;
  -- 7 running again does not duplicate
  PERFORM public.enqueue_due_notifications();
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=coach AND dedupe_key IN ('remc:'||c1,'riskc:'||c2);
  IF n<>2 THEN RAISE EXCEPTION 'FAIL duplicated coach notices'; END IF; checks:=checks+1;

  -- 8 late dropout tells the coach, without the person's name
  DELETE FROM public.class_enrollments WHERE class_id=c1 AND user_id=ath;
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=coach AND kind='late_dropout' AND body LIKE '%Queda 1 persona%';
  IF n<>1 THEN RAISE EXCEPTION 'FAIL late dropout'; END IF; checks:=checks+1;
  -- 9 leaving a class two days away is not a late dropout
  DELETE FROM public.class_enrollments WHERE class_id=c3 AND user_id=ath;
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=coach AND kind='late_dropout';
  IF n<>1 THEN RAISE EXCEPTION 'FAIL early leave notified'; END IF; checks:=checks+1;
  INSERT INTO public.class_enrollments(tenant_id,class_id,user_id,status,intent) VALUES (ta,c3,ath,'booked','going');

  -- 10-11 automatic cancellation (no signed-in actor) reaches the coach and the attendee
  UPDATE public.classes SET status='cancelled', cancelled_reason='No se alcanzó el mínimo de asistentes' WHERE id=c3;
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=coach AND kind='class_cancelled' AND title='Tu clase se ha cancelado' AND body LIKE '%mínimo%';
  IF n<>1 THEN RAISE EXCEPTION 'FAIL coach cancel notice'; END IF; checks:=checks+1;
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=ath AND kind='class_cancelled';
  IF n<>1 THEN RAISE EXCEPTION 'FAIL attendee cancel notice'; END IF; checks:=checks+1;
  -- 12 a coach who cancels their own class is not notified
  PERFORM set_config('request.jwt.claims',json_build_object('sub',coach,'role','authenticated')::text,true);
  UPDATE public.classes SET status='cancelled' WHERE id=c2;
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=coach AND dedupe_key LIKE 'cancelc:'||c2||'%';
  IF n<>0 THEN RAISE EXCEPTION 'FAIL self-cancel notified'; END IF; checks:=checks+1;
  PERFORM set_config('request.jwt.claims','',true);

  -- 13 muted kind is not stored
  INSERT INTO public.notification_prefs(user_id,disabled) VALUES (ath,array['late_dropout','announcement']);
  PERFORM public.enqueue_notification(ath,ta,'announcement','Mute','Silenciado','/dashboard','bell-muted');
  IF EXISTS(SELECT 1 FROM public.notifications WHERE user_id=ath AND dedupe_key='bell-muted') THEN RAISE EXCEPTION 'FAIL muted stored'; END IF; checks:=checks+1;

  -- 14-15 community event reaches members of every gym without a device; private event stays in its gym
  INSERT INTO public.community_events(id,tenant_id,scope,kind,title,format,starts_at,ends_at,status,origin)
    VALUES (ev,NULL,'community','competition','Bell Open','individual',now()+interval '20 days',now()+interval '21 days','published','official');
  SELECT count(*) INTO n FROM public.notifications WHERE dedupe_key='evnew:'||ev AND user_id IN (coach,ath,ath2,other);
  IF n<>4 THEN RAISE EXCEPTION 'FAIL community event audience %', n; END IF; checks:=checks+1;
  SELECT count(*) INTO n FROM public.event_notice_recipients('box',ta) u WHERE u IN (coach,ath,ath2,other);
  IF n<>3 THEN RAISE EXCEPTION 'FAIL box event audience %', n; END IF; checks:=checks+1;

  -- 16-19 inbox as the signed-in person
  PERFORM set_config('request.jwt.claims',json_build_object('sub',ath,'role','authenticated')::text,true);
  EXECUTE 'set local role authenticated';
  SELECT count(*) INTO n FROM public.notifications WHERE user_id<>ath;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL sees other notices'; END IF; checks:=checks+1;
  SELECT public.mark_notifications_read(ARRAY(SELECT id FROM public.notifications WHERE dedupe_key='bell-1')) INTO n;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL mark one read %', n; END IF; checks:=checks+1;
  SELECT public.mark_notifications_read() INTO n;
  IF n<1 THEN RAISE EXCEPTION 'FAIL mark all read'; END IF; checks:=checks+1;
  BEGIN UPDATE public.notifications SET title='x' WHERE user_id=ath; RAISE EXCEPTION 'FAIL direct edit allowed';
  EXCEPTION WHEN insufficient_privilege THEN checks:=checks+1; END;
  EXECUTE 'reset role';
  -- 20-21 marking read never touches other people's notices
  SELECT count(*) INTO n FROM public.notifications WHERE user_id IN (coach,ath2,other) AND read_at IS NOT NULL;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL marked other people read'; END IF; checks:=checks+1;
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=ath AND read_at IS NULL;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL own left unread'; END IF; checks:=checks+1;
  RAISE EXCEPTION 'NOTICE_INBOX_OK: % checks', checks;
END $test$;
