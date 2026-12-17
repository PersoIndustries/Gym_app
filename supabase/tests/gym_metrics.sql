-- Gym metrics (Gestión > Métricas); the final exception rolls back all fixtures.
-- Expected: GYM_METRICS_OK: 14 checks.
DO $test$
DECLARE
  ta uuid := gen_random_uuid(); tb uuid := gen_random_uuid();
  adm uuid := gen_random_uuid(); coach uuid := gen_random_uuid(); m1 uuid := gen_random_uuid(); m2 uuid := gen_random_uuid(); hid uuid := gen_random_uuid(); other uuid := gen_random_uuid();
  act_x uuid := gen_random_uuid(); act_y uuid := gen_random_uuid(); p uuid := gen_random_uuid();
  c1 uuid := gen_random_uuid(); c2 uuid := gen_random_uuid(); c3 uuid := gen_random_uuid(); c4 uuid := gen_random_uuid(); cb uuid := gen_random_uuid();
  d date := (date_trunc('month', now() at time zone 'Europe/Madrid') - interval '1 month')::date;
  u uuid; n integer; checks integer := 0; j jsonb; x jsonb; denied boolean;
BEGIN
  FOREACH u IN ARRAY ARRAY[adm,coach,m1,m2,hid,other] LOOP
    INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES (u,u||'@gymmetrics.test','{}','authenticated','authenticated');
  END LOOP;
  UPDATE public.profiles SET full_name='Ana Uno' WHERE id=m1;
  UPDATE public.profiles SET full_name='Bea Dos' WHERE id=m2;
  UPDATE public.profiles SET full_name='Oculta Tres', hide_attendance=true WHERE id=hid;
  INSERT INTO public.tenants(id,name,slug) VALUES (ta,'GM A','gm-'||ta),(tb,'GM B','gm-'||tb);
  INSERT INTO public.tenant_members(tenant_id,user_id,role,status) VALUES (ta,adm,'admin','active'),(ta,coach,'coach','active'),(ta,m1,'athlete','active'),(ta,m2,'athlete','active'),(ta,hid,'athlete','active'),(tb,other,'admin','active');
  INSERT INTO public.tenant_settings(tenant_id,coach_permissions) VALUES (ta,ARRAY['classes.manage']) ON CONFLICT (tenant_id) DO UPDATE SET coach_permissions=excluded.coach_permissions;
  INSERT INTO public.activity_types(id,tenant_id,name,kind) VALUES (act_x,ta,'Cross','class'),(act_y,ta,'Yoga','class');
  INSERT INTO public.membership_plans(id,tenant_id,name,price_cents,allowed_weekdays,monthly_class_limit) VALUES (p,ta,'Dos al mes',0,array[0,1,2,3,4,5,6],2);
  INSERT INTO public.user_memberships(tenant_id,user_id,plan_id,starts_on) VALUES (ta,m1,p,d),(ta,m2,p,d),(ta,hid,p,d);
  -- last month: two Cross classes, one Yoga, one cancelled; another gym has its own class
  INSERT INTO public.classes(id,tenant_id,activity_type_id,title,starts_at,ends_at,capacity,status) VALUES
    (c1,ta,act_x,'X1',((d+2)+time '10:00') at time zone 'Europe/Madrid',((d+2)+time '11:00') at time zone 'Europe/Madrid',10,'scheduled'),
    (c2,ta,act_x,'X2',((d+9)+time '10:00') at time zone 'Europe/Madrid',((d+9)+time '11:00') at time zone 'Europe/Madrid',10,'scheduled'),
    (c3,ta,act_y,'Y1',((d+3)+time '18:00') at time zone 'Europe/Madrid',((d+3)+time '19:00') at time zone 'Europe/Madrid',20,'scheduled'),
    (c4,ta,act_y,'Y off',((d+4)+time '18:00') at time zone 'Europe/Madrid',((d+4)+time '19:00') at time zone 'Europe/Madrid',20,'cancelled'),
    (cb,tb,null,'Other',((d+2)+time '10:00') at time zone 'Europe/Madrid',((d+2)+time '11:00') at time zone 'Europe/Madrid',10,'scheduled');
  SET LOCAL session_replication_role = replica;
  INSERT INTO public.class_enrollments(tenant_id,class_id,user_id,status,intent,attended) VALUES
    (ta,c1,m1,'booked','going',true),(ta,c2,m1,'booked','going',true),(ta,c3,m1,'booked','going',false),
    (ta,c1,hid,'booked','going',true),(ta,c2,hid,'booked','going',null),(ta,c4,m1,'booked','going',null),
    (ta,c3,m2,'declined','not_going',null),(tb,cb,other,'booked','going',true);
  SET LOCAL session_replication_role = origin;

  -- 1-3 an athlete, a coach without the permission and another gym's admin are refused
  FOREACH u IN ARRAY ARRAY[m1,coach,other] LOOP
    PERFORM set_config('request.jwt.claims',json_build_object('sub',u,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
    denied := false;
    BEGIN PERFORM public.gym_metrics(ta,d); EXCEPTION WHEN insufficient_privilege THEN denied := true; END;
    EXECUTE 'reset role';
    IF NOT denied THEN RAISE EXCEPTION 'FAIL % reads gym metrics', u; END IF; checks:=checks+1;
  END LOOP;
  -- 4 the platform snapshot is refused to a gym admin
  PERFORM set_config('request.jwt.claims',json_build_object('sub',adm,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
  denied := false;
  BEGIN PERFORM public.platform_ops_now(); EXCEPTION WHEN insufficient_privilege THEN denied := true; END;
  IF NOT denied THEN RAISE EXCEPTION 'FAIL gym admin reads platform snapshot'; END IF; checks:=checks+1;

  j := public.gym_metrics(ta,d+10);
  EXECUTE 'reset role';
  -- 5 totals: 3 classes given, 1 cancelled, 5 bookings, 3 attended, 1 absent, 1 unmarked, 2 people
  x := j->'totals';
  IF (x->>'classes_done')::int<>3 OR (x->>'cancelled')::int<>1 OR (x->>'spots')::int<>5 OR (x->>'attended')::int<>3 OR (x->>'absent')::int<>1 OR (x->>'unmarked')::int<>1 OR (x->>'attendees')::int<>2
    THEN RAISE EXCEPTION 'FAIL totals %', x; END IF; checks:=checks+1;
  -- 6 capacity only of this gym's given classes; the month is the calendar month asked for
  IF (x->>'capacity')::int<>40 OR (x->>'month')::date<>d OR (x->>'members')::int<>5 THEN RAISE EXCEPTION 'FAIL scope %', x; END IF; checks:=checks+1;
  -- 7 per activity: Cross has 3 attendances from 2 people, Yoga none and one absence
  SELECT a INTO x FROM jsonb_array_elements(j->'activities') a WHERE a->>'id'=act_x::text;
  IF (x->>'attended')::int<>3 OR (x->>'people')::int<>2 OR (x->>'done')::int<>2 THEN RAISE EXCEPTION 'FAIL cross %', x; END IF; checks:=checks+1;
  SELECT a INTO x FROM jsonb_array_elements(j->'activities') a WHERE a->>'id'=act_y::text;
  IF (x->>'attended')::int<>0 OR (x->>'absent')::int<>1 OR (x->>'classes')::int<>1 THEN RAISE EXCEPTION 'FAIL yoga %', x; END IF; checks:=checks+1;
  -- 9 per member: Ana came twice to Cross, missed once, and spent 3 classes of her cap of 2
  SELECT a INTO x FROM jsonb_array_elements(j->'members') a WHERE a->>'name'='Ana Uno';
  IF (x->>'attended')::int<>2 OR (x->>'absent')::int<>1 OR (x->>'booked')::int<>3 OR (x->'by_activity'->>act_x::text)::int<>2 OR (x->>'monthly_limit')::int<>2 OR x->>'plans'<>'Dos al mes'
    THEN RAISE EXCEPTION 'FAIL ana %', x; END IF; checks:=checks+1;
  -- 10 Bea declined: nothing attended, nothing spent, still listed with her plan
  SELECT a INTO x FROM jsonb_array_elements(j->'members') a WHERE a->>'name'='Bea Dos';
  IF (x->>'attended')::int<>0 OR (x->>'booked')::int<>0 OR NOT (x->>'has_plan')::boolean THEN RAISE EXCEPTION 'FAIL bea %', x; END IF; checks:=checks+1;
  -- 11 hidden identity stays anonymous and no row carries a user id
  IF j::text LIKE '%Oculta%' OR j::text LIKE '%'||hid::text||'%' OR j::text LIKE '%'||m1::text||'%' THEN RAISE EXCEPTION 'FAIL identity leak'; END IF;
  SELECT count(*) INTO n FROM jsonb_array_elements(j->'members') a WHERE a->>'name'='Anónimo' AND (a->>'attended')::int=1;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL anonymous row'; END IF; checks:=checks+1;
  -- 12 the other gym's people and classes are not in the figures
  IF jsonb_array_length(j->'members')<>5 OR jsonb_array_length(j->'days')<>((d+interval '1 month')::date-d) THEN RAISE EXCEPTION 'FAIL rows'; END IF; checks:=checks+1;
  -- 13 time slots: Cross at 10:00 twice on the same weekday
  SELECT a INTO x FROM jsonb_array_elements(j->'slots') a WHERE (a->>'hour')::int=10;
  IF (x->>'classes')::int<>2 OR (x->>'spots')::int<>4 OR (x->>'weekday')::int<>extract(isodow from d+2)::int THEN RAISE EXCEPTION 'FAIL slot %', x; END IF; checks:=checks+1;
  -- 14 a month with no classes answers with zeros
  PERFORM set_config('request.jwt.claims',json_build_object('sub',adm,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
  j := public.gym_metrics(ta,(d - interval '5 months')::date);
  EXECUTE 'reset role';
  IF (j->'totals'->>'classes')::int<>0 OR jsonb_array_length(j->'activities')<>0 THEN RAISE EXCEPTION 'FAIL empty month'; END IF; checks:=checks+1;

  RAISE EXCEPTION 'GYM_METRICS_OK: % checks', checks;
END $test$;
