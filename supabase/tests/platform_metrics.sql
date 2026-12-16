-- Platform metrics and activity tracking; the final exception rolls back all fixtures.
-- Expected: PLATFORM_METRICS_OK: 12 checks.
DO $test$
DECLARE
  ta uuid := gen_random_uuid(); tb uuid := gen_random_uuid();
  staff uuid := gen_random_uuid(); ath uuid := gen_random_uuid(); other uuid := gen_random_uuid();
  sid uuid := gen_random_uuid();
  u uuid; n integer; checks integer := 0; j jsonb; real_spots integer; denied boolean;
BEGIN
  FOREACH u IN ARRAY ARRAY[staff,ath,other] LOOP
    INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES (u,u||'@metrics.test','{}','authenticated','authenticated');
  END LOOP;
  INSERT INTO public.tenants(id,name,slug) VALUES (ta,'Metrics A','met-'||ta),(tb,'Metrics B','met-'||tb);
  INSERT INTO public.tenant_members(tenant_id,user_id,role,status) VALUES (ta,ath,'athlete','active'),(tb,other,'admin','active');
  INSERT INTO public.platform_roles(user_id,role) VALUES (staff,'developer');

  -- the athlete opens the app twice in his gym, then tries to count himself in a gym that is not his
  PERFORM set_config('request.jwt.claims',json_build_object('sub',ath,'role','authenticated','session_id',sid)::text,true); EXECUTE 'set local role authenticated';
  PERFORM public.touch_activity(ta,true);
  PERFORM public.touch_activity(ta,false);
  PERFORM public.touch_activity(ta,true);
  PERFORM public.touch_activity(tb,true);
  -- 1 he cannot read the activity table
  SELECT count(*) INTO n FROM public.user_activity;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL member reads activity (%)', n; END IF; checks:=checks+1;
  -- 2 nor write to it directly
  denied := false;
  BEGIN INSERT INTO public.user_activity(bucket,user_id,tenant_id) VALUES (date_trunc('hour',now()),ath,tb); EXCEPTION WHEN insufficient_privilege THEN denied := true; END;
  IF NOT denied THEN RAISE EXCEPTION 'FAIL member writes activity'; END IF; checks:=checks+1;
  -- 3 nor read the metrics
  denied := false;
  BEGIN PERFORM public.platform_metrics(7,null); EXCEPTION WHEN insufficient_privilege THEN denied := true; END;
  IF NOT denied THEN RAISE EXCEPTION 'FAIL member reads metrics'; END IF; checks:=checks+1;
  EXECUTE 'reset role';

  -- 4 one row per hour, person and gym, with two openings
  SELECT count(*), max(opens) INTO n, real_spots FROM public.user_activity WHERE user_id=ath AND tenant_id=ta;
  IF n<>1 OR real_spots<>2 THEN RAISE EXCEPTION 'FAIL gym activity rows % opens %', n, real_spots; END IF; checks:=checks+1;
  -- 5 the foreign gym was not credited: that visit counts without a gym
  SELECT count(*) INTO n FROM public.user_activity WHERE user_id=ath AND tenant_id=tb;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL foreign gym credited'; END IF; checks:=checks+1;
  SELECT count(*) INTO n FROM public.user_activity WHERE user_id=ath AND tenant_id IS NULL;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL gymless visit missing'; END IF; checks:=checks+1;
  -- 7 one login per session, however many times the app is opened
  SELECT count(*) INTO n FROM public.user_logins WHERE user_id=ath AND session_id=sid;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL login rows %', n; END IF; checks:=checks+1;

  -- platform staff reads the figures
  PERFORM set_config('request.jwt.claims',json_build_object('sub',staff,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
  j := public.platform_metrics(7,ta);
  -- 8 the athlete counts as active today in his gym, and the series has the 7 days
  IF (j->'totals'->>'active_today')::int<>1 OR (j->'totals'->>'online_now')::int<>1 THEN RAISE EXCEPTION 'FAIL gym active %', j->'totals'; END IF; checks:=checks+1;
  IF jsonb_array_length(j->'days')<>7 OR (j->'days'->6->>'active')::int<>1 OR (j->'days'->6->>'opens')::int<>2 OR (j->'days'->6->>'logins')::int<>1 THEN RAISE EXCEPTION 'FAIL day series %', j->'days'->6; END IF; checks:=checks+1;
  -- 10 nobody is active in the other gym
  j := public.platform_metrics(7,tb);
  IF (j->'totals'->>'active_today')::int<>0 THEN RAISE EXCEPTION 'FAIL other gym active'; END IF; checks:=checks+1;
  -- 11 per-gym summary carries the member count
  SELECT (x->>'members')::int INTO n FROM jsonb_array_elements(j->'tenants') x WHERE x->>'id'=ta::text;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL gym members %', n; END IF; checks:=checks+1;
  j := public.platform_metrics(365,null);
  EXECUTE 'reset role';
  -- 12 attendance in the series matches the real bookings of the last year
  SELECT count(*) INTO real_spots FROM public.class_enrollments e JOIN public.classes c ON c.id=e.class_id
   WHERE e.status='booked' AND c.status<>'cancelled'
     AND c.starts_at >= (((now() at time zone 'Europe/Madrid')::date - 364)::timestamp at time zone 'Europe/Madrid')
     AND c.starts_at < (((now() at time zone 'Europe/Madrid')::date + 1)::timestamp at time zone 'Europe/Madrid');
  SELECT coalesce(sum((x->>'spots')::int),0) INTO n FROM jsonb_array_elements(j->'days') x;
  IF n<>real_spots THEN RAISE EXCEPTION 'FAIL spots % vs %', n, real_spots; END IF; checks:=checks+1;

  RAISE EXCEPTION 'PLATFORM_METRICS_OK: % checks', checks;
END $test$;
