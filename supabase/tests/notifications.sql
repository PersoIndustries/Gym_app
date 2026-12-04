-- Real RLS checks; the final exception rolls back all fixtures.
-- Expected: NOTIFICATIONS_OK: 12 checks.
DO $test$
DECLARE
  ta uuid := gen_random_uuid(); tb uuid := gen_random_uuid();
  ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid();
  n integer; blocked boolean;
BEGIN
  INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
    (ua,ua||'@notifications.test','{}','authenticated','authenticated'),
    (ub,ub||'@notifications.test','{}','authenticated','authenticated');
  INSERT INTO public.tenants(id,name,slug) VALUES (ta,'Notice A','notice-'||ta),(tb,'Notice B','notice-'||tb);
  INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES (ta,ua,'admin'),(tb,ub,'admin');
  INSERT INTO public.push_subscriptions(user_id,endpoint,p256dh,auth) VALUES
    (ua,'https://fcm.googleapis.com/test-'||ua,'test','test'),(ub,'https://fcm.googleapis.com/test-'||ub,'test','test');
  INSERT INTO public.notification_prefs(user_id,disabled) VALUES (ua,'{}'),(ub,array['weekly_digest']);
  PERFORM public.enqueue_notification(ua,ta,'class_reminder','A','A','/calendar','test-a');
  PERFORM public.enqueue_notification(ua,ta,'class_reminder','A','A','/calendar','test-a');
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=ua;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL duplicate notice'; END IF;
  PERFORM public.enqueue_notification(ub,tb,'weekly_digest','B','B','/calendar','disabled-b');
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=ub;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL disabled notice queued'; END IF;
  PERFORM public.enqueue_notification(ub,tb,'class_reminder','B','B','/calendar','test-b');
  SELECT count(*) INTO n FROM public.claim_user_notifications(ua,20);
  IF n<>1 THEN RAISE EXCEPTION 'FAIL scoped claim'; END IF;
  IF EXISTS(SELECT 1 FROM public.notifications WHERE user_id=ub AND claimed_at IS NOT NULL) THEN RAISE EXCEPTION 'FAIL claimed other user'; END IF;
  PERFORM set_config('request.jwt.claims',json_build_object('sub',ua,'role','authenticated')::text,true);
  EXECUTE 'set local role authenticated';
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=ua;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL own notice hidden'; END IF;
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=ub;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL other notice visible'; END IF;
  SELECT count(*) INTO n FROM public.push_subscriptions WHERE user_id=ub;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL other device visible'; END IF;
  SELECT count(*) INTO n FROM public.notification_prefs WHERE user_id=ub;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL other preferences visible'; END IF;
  UPDATE public.notification_prefs SET disabled='{}' WHERE user_id=ub;
  GET DIAGNOSTICS n=row_count; IF n<>0 THEN RAISE EXCEPTION 'FAIL edits other preferences'; END IF;
  DELETE FROM public.push_subscriptions WHERE user_id=ub;
  GET DIAGNOSTICS n=row_count; IF n<>0 THEN RAISE EXCEPTION 'FAIL deletes other devices'; END IF;
  blocked:=false;
  BEGIN PERFORM public.claim_notifications(1); EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL claims global queue'; END IF;
  blocked:=false;
  BEGIN PERFORM public.claim_user_notifications(ub,1); EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL claims other queue'; END IF;
  EXECUTE 'reset role';
  RAISE EXCEPTION 'NOTIFICATIONS_OK: 12 checks';
END $test$;