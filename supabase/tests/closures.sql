-- Closure validation and display-only quota access; the final exception rolls back all fixtures.
-- Expected: CLOSURES_OK: 5 checks.
DO $test$
DECLARE ta uuid := gen_random_uuid(); tb uuid := gen_random_uuid(); pa uuid; pb uuid; ev uuid; blocked boolean; n integer; checks integer := 0;
BEGIN
  INSERT INTO public.tenants(id,name,slug) VALUES (ta,'Closure A','clo-'||ta),(tb,'Closure B','clo-'||tb);
  INSERT INTO public.membership_plans(tenant_id,name) VALUES(ta,'Premium A') RETURNING id INTO pa;
  INSERT INTO public.membership_plans(tenant_id,name) VALUES(tb,'Premium B') RETURNING id INTO pb;
  INSERT INTO public.gym_events(tenant_id,title,starts_at,ends_at,open_plan_ids) VALUES(ta,'Festivo',now()+interval '10 day',now()+interval '11 day',ARRAY[pa,pa]) RETURNING id INTO ev;
  SELECT cardinality(open_plan_ids) INTO n FROM public.gym_events WHERE id=ev; IF n<>1 THEN RAISE EXCEPTION 'FAIL own plan not stored once'; END IF; checks:=checks+1;
  blocked:=false; BEGIN INSERT INTO public.gym_events(tenant_id,title,starts_at,ends_at,open_plan_ids) VALUES(ta,'Otro',now()+interval '20 day',now()+interval '21 day',ARRAY[pb]); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL other gym plan accepted'; END IF; checks:=checks+1;
  blocked:=false; BEGIN UPDATE public.gym_events SET ends_at=starts_at WHERE id=ev; EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL end not after start accepted'; END IF; checks:=checks+1;
  blocked:=false; BEGIN UPDATE public.gym_events SET title='  ' WHERE id=ev; EXCEPTION WHEN OTHERS THEN blocked:=true; END;
  IF NOT blocked THEN RAISE EXCEPTION 'FAIL blank title accepted'; END IF; checks:=checks+1;
  DELETE FROM public.gym_events WHERE id=ev; GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'FAIL delete'; END IF; checks:=checks+1;
  RAISE EXCEPTION 'CLOSURES_OK: % checks', checks;
END $test$;
