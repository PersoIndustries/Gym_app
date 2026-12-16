-- External organizer proposals and platform event management; the final exception rolls back all fixtures.
-- Expected: EVENT_PROPOSALS_OK: 23 checks.
DO $test$
DECLARE
  sa uuid := gen_random_uuid(); ath uuid := gen_random_uuid(); t uuid := gen_random_uuid();
  pid uuid; pid2 uuid; ev uuid; gymev uuid := gen_random_uuid(); n integer; failed boolean; checks integer := 0; p public.event_proposals; e public.community_events;
BEGIN
  INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
    (sa,sa||'@prop.test','{}','authenticated','authenticated'),(ath,ath||'@prop.test','{}','authenticated','authenticated');
  INSERT INTO public.tenants(id,name,slug) VALUES (t,'Prop Gym','prop-'||t);
  INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES (t,ath,'athlete');
  INSERT INTO public.platform_roles(user_id,role) VALUES (sa,'super_admin');
  INSERT INTO public.community_events(id,tenant_id,scope,origin,kind,format,title,starts_at,ends_at,status)
    VALUES (gymev,t,'community','gym','competition','individual','Prop Gym Open',now()+interval '10 days',now()+interval '11 days','published');

  -- A visitor without an account sends a proposal and cannot read any.
  PERFORM set_config('request.jwt.claims','{"role":"anon"}',true);
  EXECUTE 'set local role anon';
  pid := public.submit_event_proposal('  Prop Throwdown ','competition','pairs',now()+interval '30 days',now()+interval '31 days','Madrid','https://prop.example/throwdown','Dos días','Prop Org','Ana Prop','ANA@Prop.Test','+34 600 000 000');
  IF pid IS NULL THEN RAISE EXCEPTION 'FAIL anon could not submit'; END IF; checks := checks + 1;
  failed := false; BEGIN SELECT count(*) INTO n FROM public.event_proposals; IF n = 0 THEN failed := true; END IF; EXCEPTION WHEN OTHERS THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL anon read proposals'; END IF; checks := checks + 1;
  failed := false; BEGIN PERFORM public.submit_event_proposal('Prop Bad','competition','pairs',now()+interval '30 days',now()+interval '31 days','Madrid','http://prop.example','','','Ana','ana@prop.test',''); EXCEPTION WHEN OTHERS THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL non-https link accepted'; END IF; checks := checks + 1;
  failed := false; BEGIN PERFORM public.submit_event_proposal('Prop Bad','competition','pairs',now()+interval '31 days',now()+interval '30 days','Madrid','','','','Ana','ana@prop.test',''); EXCEPTION WHEN OTHERS THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL inverted dates accepted'; END IF; checks := checks + 1;
  failed := false; BEGIN PERFORM public.submit_event_proposal('Prop Bad','competition','pairs',now()+interval '30 days',now()+interval '31 days','Madrid','','','','Ana','ana@',''); EXCEPTION WHEN OTHERS THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL bad email accepted'; END IF; checks := checks + 1;
  failed := false; BEGIN PERFORM public.submit_event_proposal('Prop Bad','party','pairs',now()+interval '30 days',now()+interval '31 days','Madrid','','','','Ana','ana@prop.test',''); EXCEPTION WHEN OTHERS THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL unknown kind accepted'; END IF; checks := checks + 1;

  EXECUTE 'reset role';
  SELECT * INTO p FROM public.event_proposals WHERE id = pid;
  IF p.title <> 'Prop Throwdown' OR p.contact_email <> 'ana@prop.test' OR p.status <> 'pending' THEN RAISE EXCEPTION 'FAIL stored proposal: %', to_jsonb(p); END IF; checks := checks + 1;
  SELECT count(*) INTO n FROM public.notifications WHERE user_id = sa AND kind = 'event_proposal' AND url = '/platform/events';
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL super admin notice: %', n; END IF; checks := checks + 1;

  -- A gym member sees no proposals, cannot review them and cannot delete events.
  PERFORM set_config('request.jwt.claims',json_build_object('sub',ath,'role','authenticated')::text,true);
  EXECUTE 'set local role authenticated';
  SELECT count(*) INTO n FROM public.event_proposals;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL athlete read proposals'; END IF; checks := checks + 1;
  failed := false; BEGIN PERFORM public.review_event_proposal(pid,true,null); EXCEPTION WHEN OTHERS THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL athlete reviewed proposal'; END IF; checks := checks + 1;
  DELETE FROM public.community_events WHERE id = gymev; GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL athlete deleted event'; END IF; checks := checks + 1;
  SELECT count(*) INTO n FROM public.platform_event_inbox();
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL athlete read platform inbox'; END IF; checks := checks + 1;

  -- The super admin approves: the event is published as external for the whole community.
  PERFORM set_config('request.jwt.claims',json_build_object('sub',sa,'role','authenticated')::text,true);
  SELECT proposals INTO n FROM public.platform_event_inbox();
  IF coalesce(n,0) < 1 THEN RAISE EXCEPTION 'FAIL inbox count: %', n; END IF; checks := checks + 1;
  ev := public.review_event_proposal(pid,true,null);
  SELECT * INTO e FROM public.community_events WHERE id = ev;
  IF e.origin <> 'external' OR e.scope <> 'community' OR e.status <> 'published' OR e.tenant_id IS NOT NULL OR e.title <> 'Prop Throwdown' THEN RAISE EXCEPTION 'FAIL approved event: %', to_jsonb(e); END IF; checks := checks + 1;
  SELECT * INTO p FROM public.event_proposals WHERE id = pid;
  IF p.status <> 'approved' OR p.event_id IS DISTINCT FROM ev OR p.reviewed_by IS DISTINCT FROM sa THEN RAISE EXCEPTION 'FAIL approved proposal'; END IF; checks := checks + 1;
  failed := false; BEGIN PERFORM public.review_event_proposal(pid,false,'tarde'); EXCEPTION WHEN OTHERS THEN failed := true; END;
  IF NOT failed THEN RAISE EXCEPTION 'FAIL proposal reviewed twice'; END IF; checks := checks + 1;

  -- The super admin deletes any community event: a gym's and a published external one.
  DELETE FROM public.community_events WHERE id = gymev; GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 THEN RAISE EXCEPTION 'FAIL super admin could not delete gym event'; END IF; checks := checks + 1;
  DELETE FROM public.community_events WHERE id = ev; GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 1 OR (SELECT event_id FROM public.event_proposals WHERE id = pid) IS NOT NULL THEN RAISE EXCEPTION 'FAIL super admin could not delete external event'; END IF; checks := checks + 1;

  -- Rejecting keeps the reason and publishes nothing; proposals can be deleted.
  pid2 := public.submit_event_proposal('Prop Second','race','individual',now()+interval '40 days',now()+interval '40 days','Valencia','','','','Luis Prop','luis@prop.test','');
  PERFORM public.review_event_proposal(pid2,false,'  Falta información  ');
  SELECT * INTO p FROM public.event_proposals WHERE id = pid2;
  IF p.status <> 'rejected' OR p.review_note <> 'Falta información' OR p.event_id IS NOT NULL THEN RAISE EXCEPTION 'FAIL rejected proposal: %', to_jsonb(p); END IF; checks := checks + 1;
  DELETE FROM public.event_proposals WHERE id IN (pid, pid2); GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2 THEN RAISE EXCEPTION 'FAIL super admin could not delete proposals'; END IF; checks := checks + 1;

  -- Approve with edited fields and without notifying the community.
  -- Contar avisos como rol de sesión (no authenticated): RLS solo deja ver las propias notificaciones.
  EXECUTE 'reset role';
  pid := public.submit_event_proposal('Prop Draft','meetup','teams',now()+interval '50 days',now()+interval '50 days','Sevilla','https://prop.example/a','Borrador','Prop Org','Ana Prop','ana@prop.test','');
  PERFORM set_config('request.jwt.claims',json_build_object('sub',sa,'role','authenticated')::text,true);
  EXECUTE 'set local role authenticated';
  ev := public.review_event_proposal(pid, true, null, false, 'Prop Edited', 'seminar', 'individual', now()+interval '51 days', now()+interval '52 days', 'Bilbao', 'https://prop.example/b', 'Texto final');
  EXECUTE 'reset role';
  SELECT * INTO e FROM public.community_events WHERE id = ev;
  IF e.title <> 'Prop Edited' OR e.kind <> 'seminar' OR e.format <> 'individual' OR e.location <> 'Bilbao' OR e.url <> 'https://prop.example/b' OR e.description <> 'Texto final' OR e.notify_on_publish IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'FAIL edited approve: %', to_jsonb(e);
  END IF; checks := checks + 1;
  SELECT count(*) INTO n FROM public.notifications WHERE kind = 'event_new' AND url = '/events/' || ev AND user_id = ath;
  IF n <> 0 THEN RAISE EXCEPTION 'FAIL silent publish still notified: %', n; END IF; checks := checks + 1;
  DELETE FROM public.community_events WHERE id = ev;
  pid2 := public.submit_event_proposal('Prop Loud','race','individual',now()+interval '60 days',now()+interval '60 days','Zaragoza','','','','Luis Prop','luis@prop.test','');
  PERFORM set_config('request.jwt.claims',json_build_object('sub',sa,'role','authenticated')::text,true);
  EXECUTE 'set local role authenticated';
  ev := public.review_event_proposal(pid2, true, null, true);
  EXECUTE 'reset role';
  SELECT count(*) INTO n FROM public.notifications WHERE kind = 'event_new' AND url = '/events/' || ev AND user_id = ath;
  IF n < 1 THEN RAISE EXCEPTION 'FAIL notify publish skipped notices: %', n; END IF; checks := checks + 1;

  RAISE EXCEPTION 'EVENT_PROPOSALS_OK: % checks', checks;
END $test$;
