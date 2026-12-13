-- Join-request notices; the final exception rolls back all fixtures.
-- Expected: JOIN_NOTICES_OK: 14 checks.
DO $test$
DECLARE
  ta uuid := gen_random_uuid(); tb uuid := gen_random_uuid(); role_id uuid;
  adm uuid := gen_random_uuid(); muted uuid := gen_random_uuid(); susp uuid := gen_random_uuid();
  coach uuid := gen_random_uuid(); lead uuid := gen_random_uuid(); ath uuid := gen_random_uuid();
  other uuid := gen_random_uuid(); r1 uuid := gen_random_uuid(); r2 uuid := gen_random_uuid(); r3 uuid := gen_random_uuid();
  code text := 'JN' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
  req uuid; n integer; checks integer := 0; u uuid;
BEGIN
  FOREACH u IN ARRAY ARRAY[adm,muted,susp,coach,lead,ath,other,r1,r2,r3] LOOP
    INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES (u,u||'@join.test','{}','authenticated','authenticated');
  END LOOP;
  UPDATE public.profiles SET full_name='Ana Solicita' WHERE id=r1;
  INSERT INTO public.tenants(id,name,slug) VALUES (ta,'Join A','join-'||ta),(tb,'Join B','join-'||tb);
  INSERT INTO public.tenant_custom_roles(tenant_id,name,permissions) VALUES (ta,'Recepción',ARRAY['members.view','members.review_join']) RETURNING id INTO role_id;
  INSERT INTO public.tenant_members(tenant_id,user_id,role,status) VALUES
    (ta,adm,'admin','active'),(ta,muted,'admin','active'),(ta,susp,'admin','suspended'),
    (ta,coach,'coach','active'),(ta,ath,'athlete','active'),(tb,other,'admin','active');
  INSERT INTO public.tenant_members(tenant_id,user_id,role,custom_role_id) VALUES (ta,lead,'coach',role_id);
  INSERT INTO public.notification_prefs(user_id,disabled) VALUES (muted,ARRAY['join_request']);
  INSERT INTO public.tenant_invites(tenant_id,code,role,requires_approval) VALUES (ta,code,'athlete',true),(ta,code||'D','athlete',false);

  -- r1 asks to join with a code that needs approval
  PERFORM set_config('request.jwt.claims',json_build_object('sub',r1,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
  PERFORM public.join_tenant_with_code(code);
  PERFORM public.join_tenant_with_code(code);
  EXECUTE 'reset role';
  SELECT id INTO req FROM public.tenant_join_requests WHERE tenant_id=ta AND user_id=r1;
  -- 1 the admin is told who asks and is sent to the members screen; asking twice does not repeat it
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=adm AND kind='join_request' AND tenant_id=ta AND url='/admin/members' AND body LIKE 'Ana Solicita quiere unirse a Join A%' AND read_at IS NULL;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL admin not told once (%)', n; END IF; checks:=checks+1;
  -- 2 a coach who was given the permission is told too
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=lead AND kind='join_request';
  IF n<>1 THEN RAISE EXCEPTION 'FAIL permitted coach not told'; END IF; checks:=checks+1;
  -- 3 a regular coach is not
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=coach AND kind='join_request';
  IF n<>0 THEN RAISE EXCEPTION 'FAIL regular coach told'; END IF; checks:=checks+1;
  -- 4 nor athletes, suspended admins, the admin of another gym or the person asking
  SELECT count(*) INTO n FROM public.notifications WHERE user_id IN (ath,susp,other,r1) AND kind='join_request';
  IF n<>0 THEN RAISE EXCEPTION 'FAIL told someone who cannot review'; END IF; checks:=checks+1;
  -- 5 an admin who muted this notice gets nothing
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=muted;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL muted admin told'; END IF; checks:=checks+1;
  -- 6 nothing for the person until someone decides
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=r1;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL early welcome'; END IF; checks:=checks+1;

  -- approval by the admin
  PERFORM set_config('request.jwt.claims',json_build_object('sub',adm,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
  PERFORM public.review_join_request(req,true);
  EXECUTE 'reset role';
  -- 7 the new member is welcomed to that gym
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=r1 AND kind='join_approved' AND tenant_id=ta AND title='¡Bienvenido a Join A!' AND url='/dashboard';
  IF n<>1 THEN RAISE EXCEPTION 'FAIL no welcome'; END IF; checks:=checks+1;
  -- 8 the other reviewer's notice is no longer pending
  SELECT count(*) INTO n FROM public.notifications WHERE user_id IN (adm,lead) AND kind='join_request' AND read_at IS NOT NULL AND sent_at IS NOT NULL;
  IF n<>2 THEN RAISE EXCEPTION 'FAIL handled request still pending'; END IF; checks:=checks+1;

  -- r2 asks and is rejected
  PERFORM set_config('request.jwt.claims',json_build_object('sub',r2,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
  PERFORM public.join_tenant_with_code(code);
  EXECUTE 'reset role';
  SELECT id INTO req FROM public.tenant_join_requests WHERE tenant_id=ta AND user_id=r2;
  PERFORM set_config('request.jwt.claims',json_build_object('sub',lead,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
  PERFORM public.review_join_request(req,false);
  EXECUTE 'reset role';
  -- 9 a rejection sends no welcome
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=r2;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL rejected person notified'; END IF; checks:=checks+1;
  -- 10 the request notice of the rejected person is closed as well
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=adm AND kind='join_request' AND read_at IS NULL;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL rejected request still pending'; END IF; checks:=checks+1;
  -- 11 asking again after a rejection tells the reviewers again
  PERFORM set_config('request.jwt.claims',json_build_object('sub',r2,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
  PERFORM public.join_tenant_with_code(code);
  EXECUTE 'reset role';
  SELECT count(*) INTO n FROM public.notifications WHERE user_id=adm AND kind='join_request' AND read_at IS NULL;
  IF n<>1 THEN RAISE EXCEPTION 'FAIL second request not told'; END IF; checks:=checks+1;
  -- 12 withdrawing the request closes the notice
  DELETE FROM public.tenant_join_requests WHERE id=req;
  SELECT count(*) INTO n FROM public.notifications WHERE user_id IN (adm,lead) AND kind='join_request' AND read_at IS NULL;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL withdrawn request still pending'; END IF; checks:=checks+1;

  -- 13 a code without approval lets the person in with no request notice
  SELECT count(*) INTO n FROM public.notifications WHERE kind='join_request' AND tenant_id=ta;
  PERFORM set_config('request.jwt.claims',json_build_object('sub',r3,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
  PERFORM public.join_tenant_with_code(code||'D');
  EXECUTE 'reset role';
  IF (SELECT count(*) FROM public.notifications WHERE kind='join_request' AND tenant_id=ta)<>n OR NOT public.is_tenant_member(r3,ta) THEN RAISE EXCEPTION 'FAIL direct join notified'; END IF; checks:=checks+1;
  -- 14 the other gym never saw anything
  SELECT count(*) INTO n FROM public.notifications WHERE tenant_id=tb OR user_id=other;
  IF n<>0 THEN RAISE EXCEPTION 'FAIL leaked to another gym'; END IF; checks:=checks+1;

  RAISE EXCEPTION 'JOIN_NOTICES_OK: % checks', checks;
END $test$;
