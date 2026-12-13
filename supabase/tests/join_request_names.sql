-- Pending join applicants are not members yet; reviewers must still read their name.
-- Expected: JOIN_REQUEST_NAMES_OK: N checks. The final exception rolls back fixtures.
DO $test$
DECLARE
  ta uuid := gen_random_uuid(); tb uuid := gen_random_uuid(); role_id uuid;
  adm uuid := gen_random_uuid(); coach uuid := gen_random_uuid(); lead uuid := gen_random_uuid();
  ath uuid := gen_random_uuid(); other uuid := gen_random_uuid(); r1 uuid := gen_random_uuid();
  code text := 'JN' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  n integer; checks integer := 0; nm text;
BEGIN
  INSERT INTO auth.users(id, email, raw_user_meta_data, aud, role) VALUES
    (adm, adm || '@joinname.test', '{}', 'authenticated', 'authenticated'),
    (coach, coach || '@joinname.test', '{}', 'authenticated', 'authenticated'),
    (lead, lead || '@joinname.test', '{}', 'authenticated', 'authenticated'),
    (ath, ath || '@joinname.test', '{}', 'authenticated', 'authenticated'),
    (other, other || '@joinname.test', '{}', 'authenticated', 'authenticated'),
    (r1, r1 || '@joinname.test', '{"full_name":"Ana Solicita"}', 'authenticated', 'authenticated');
  UPDATE public.profiles SET full_name = 'Ana Solicita' WHERE id = r1;
  INSERT INTO public.tenants(id, name, slug) VALUES (ta, 'Join Names A', 'jn-' || ta), (tb, 'Join Names B', 'jn-' || tb);
  INSERT INTO public.tenant_custom_roles(tenant_id, name, permissions)
    VALUES (ta, 'Recepción', ARRAY['members.view', 'members.review_join']) RETURNING id INTO role_id;
  INSERT INTO public.tenant_members(tenant_id, user_id, role) VALUES
    (ta, adm, 'admin'), (ta, coach, 'coach'), (ta, ath, 'athlete'), (tb, other, 'admin');
  INSERT INTO public.tenant_members(tenant_id, user_id, role, custom_role_id) VALUES (ta, lead, 'coach', role_id);
  INSERT INTO public.tenant_invites(tenant_id, code, role, requires_approval) VALUES (ta, code, 'athlete', true);

  PERFORM set_config('request.jwt.claims', json_build_object('sub', r1, 'role', 'authenticated')::text, true);
  EXECUTE 'set local role authenticated';
  PERFORM public.join_tenant_with_code(code);
  EXECUTE 'reset role';

  -- 1 gym admin sees the pending applicant's name
  PERFORM set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  EXECUTE 'set local role authenticated';
  SELECT full_name INTO nm FROM public.profiles WHERE id = r1;
  IF nm IS DISTINCT FROM 'Ana Solicita' THEN RAISE EXCEPTION 'FAIL admin cannot read pending name'; END IF; checks := checks + 1;
  SELECT count(*) INTO n FROM public.tenant_join_requests WHERE tenant_id = ta AND user_id = r1 AND status = 'pending';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL admin cannot read join request'; END IF; checks := checks + 1;
  EXECUTE 'reset role';

  -- 2 coach given review permission sees the name
  PERFORM set_config('request.jwt.claims', json_build_object('sub', lead, 'role', 'authenticated')::text, true);
  EXECUTE 'set local role authenticated';
  SELECT full_name INTO nm FROM public.profiles WHERE id = r1;
  IF nm IS DISTINCT FROM 'Ana Solicita' THEN RAISE EXCEPTION 'FAIL permitted coach cannot read pending name'; END IF; checks := checks + 1;
  SELECT count(*) INTO n FROM public.tenant_join_requests WHERE tenant_id = ta AND status = 'pending';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL permitted coach cannot read join request'; END IF; checks := checks + 1;
  EXECUTE 'reset role';

  -- 3 regular coach (members.view, no review) does not
  PERFORM set_config('request.jwt.claims', json_build_object('sub', coach, 'role', 'authenticated')::text, true);
  EXECUTE 'set local role authenticated';
  SELECT count(*) INTO n FROM public.profiles WHERE id = r1;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL regular coach reads pending profile'; END IF; checks := checks + 1;
  SELECT count(*) INTO n FROM public.tenant_join_requests WHERE tenant_id = ta;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL regular coach reads join requests'; END IF; checks := checks + 1;
  EXECUTE 'reset role';

  -- 4 athlete of the gym does not
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ath, 'role', 'authenticated')::text, true);
  EXECUTE 'set local role authenticated';
  SELECT count(*) INTO n FROM public.profiles WHERE id = r1;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL athlete reads pending profile'; END IF; checks := checks + 1;
  EXECUTE 'reset role';

  -- 5 admin of another gym does not
  PERFORM set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  EXECUTE 'set local role authenticated';
  SELECT count(*) INTO n FROM public.profiles WHERE id = r1;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL other gym reads pending profile'; END IF; checks := checks + 1;
  SELECT count(*) INTO n FROM public.tenant_join_requests WHERE tenant_id = ta;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL other gym reads join requests'; END IF; checks := checks + 1;
  EXECUTE 'reset role';

  RAISE EXCEPTION 'JOIN_REQUEST_NAMES_OK: % checks', checks;
END $test$;
