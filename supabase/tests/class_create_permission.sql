-- Athletes and coaches without create_delete cannot insert classes.
-- Expected: CLASS_CREATE_PERMISSION_OK: N checks. Final exception rolls back.
DO $test$
DECLARE
  t uuid := gen_random_uuid();
  adm uuid := gen_random_uuid(); coach uuid := gen_random_uuid(); lead uuid := gen_random_uuid(); ath uuid := gen_random_uuid();
  role_id uuid; n integer; checks integer := 0; failed boolean;
BEGIN
  INSERT INTO auth.users(id, email, raw_user_meta_data, aud, role)
  SELECT u, u || '@classcreate.test', '{}', 'authenticated', 'authenticated'
  FROM unnest(ARRAY[adm, coach, lead, ath]) u;
  INSERT INTO public.tenants(id, name, slug) VALUES (t, 'Create Test', 'cc-' || t);
  INSERT INTO public.tenant_settings(tenant_id, coach_permissions)
    VALUES (t, ARRAY['classes.manage', 'wod.manage_any', 'attendance.manage', 'members.view']);
  INSERT INTO public.tenant_custom_roles(tenant_id, name, permissions)
    VALUES (t, 'Solo WOD', ARRAY['classes.manage', 'wod.manage_own']) RETURNING id INTO role_id;
  INSERT INTO public.tenant_members(tenant_id, user_id, role) VALUES
    (t, adm, 'admin'), (t, coach, 'coach'), (t, ath, 'athlete');
  INSERT INTO public.tenant_members(tenant_id, user_id, role, custom_role_id)
    VALUES (t, lead, 'coach', role_id);

  -- 1 athlete cannot create
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ath, 'role', 'authenticated')::text, true);
  EXECUTE 'set local role authenticated';
  failed := false;
  BEGIN
    INSERT INTO public.classes(tenant_id, title, starts_at, ends_at, capacity)
    VALUES (t, 'Athlete class', now() + interval '2 day', now() + interval '2 day 1 hour', 10);
  EXCEPTION WHEN OTHERS THEN failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL athlete created a class'; END IF; checks := checks + 1;
  EXECUTE 'reset role';

  -- 2 coach with classes.manage but without create_delete cannot create
  PERFORM set_config('request.jwt.claims', json_build_object('sub', coach, 'role', 'authenticated')::text, true);
  EXECUTE 'set local role authenticated';
  IF public.has_tenant_permission(coach, t, 'classes.edit_any') IS NOT TRUE THEN RAISE EXCEPTION 'FAIL manage should still edit'; END IF; checks := checks + 1;
  IF public.has_tenant_permission(coach, t, 'classes.create_delete') THEN RAISE EXCEPTION 'FAIL manage implied create'; END IF; checks := checks + 1;
  failed := false;
  BEGIN
    INSERT INTO public.classes(tenant_id, title, coach_id, starts_at, ends_at, capacity)
    VALUES (t, 'Coach class', coach, now() + interval '3 day', now() + interval '3 day 1 hour', 10);
  EXCEPTION WHEN OTHERS THEN failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL coach without create_delete created a class'; END IF; checks := checks + 1;
  EXECUTE 'reset role';

  -- 3 custom role with manage but not create_delete cannot create
  PERFORM set_config('request.jwt.claims', json_build_object('sub', lead, 'role', 'authenticated')::text, true);
  EXECUTE 'set local role authenticated';
  IF public.has_tenant_permission(lead, t, 'classes.create_delete') THEN RAISE EXCEPTION 'FAIL custom role implied create'; END IF; checks := checks + 1;
  failed := false;
  BEGIN
    INSERT INTO public.classes(tenant_id, title, coach_id, starts_at, ends_at, capacity)
    VALUES (t, 'Lead class', lead, now() + interval '4 day', now() + interval '4 day 1 hour', 10);
  EXCEPTION WHEN OTHERS THEN failed := true;
  END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL custom role created a class'; END IF; checks := checks + 1;
  EXECUTE 'reset role';

  -- 4 admin can create
  PERFORM set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  EXECUTE 'set local role authenticated';
  INSERT INTO public.classes(tenant_id, title, starts_at, ends_at, capacity)
  VALUES (t, 'Admin class', now() + interval '5 day', now() + interval '5 day 1 hour', 10);
  SELECT count(*) INTO n FROM public.classes WHERE tenant_id = t AND title = 'Admin class';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL admin could not create'; END IF; checks := checks + 1;
  EXECUTE 'reset role';

  RAISE EXCEPTION 'CLASS_CREATE_PERMISSION_OK: % checks', checks;
END $test$;
