-- Real checks for activities inside events. Final exception rolls back all fixtures; expected EVENT_ACTIVITIES_OK.
DO $test$
DECLARE
 ta uuid:=gen_random_uuid(); tb uuid:=gen_random_uuid();
 a uuid:=gen_random_uuid(); m uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); p uuid:=gen_random_uuid();
 e1 uuid; e2 uuid; act1 uuid; act2 uuid; n integer; failed boolean; r record; s text;
 t0 timestamptz:=now()+interval '10 days'; t1 timestamptz:=now()+interval '11 days';
BEGIN
 INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role)
  SELECT u,u||'@act.test','{}','authenticated','authenticated' FROM unnest(ARRAY[a,m,b,d,p]) u;
 INSERT INTO public.tenants(id,name,slug) VALUES(ta,'Act A','act-'||ta),(tb,'Act B','act-'||tb);
 INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES(ta,a,'admin'),(ta,m,'athlete'),(tb,b,'admin'),(tb,d,'athlete');
 INSERT INTO public.platform_roles(user_id,role) VALUES(p,'super_admin');
 UPDATE public.profiles SET hide_attendance=true WHERE id=m;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 INSERT INTO public.community_events(tenant_id,scope,title,starts_at,ends_at,status) VALUES(ta,'community','General A',t0,t1,'published') RETURNING id INTO e1;
 INSERT INTO public.community_events(tenant_id,scope,title,starts_at,ends_at,status) VALUES(ta,'box','Privado A',t0,t1,'published') RETURNING id INTO e2;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
 UPDATE public.community_events SET status='published' WHERE id=e1;

 -- 1. Owner gym creates an official activity
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
 INSERT INTO public.event_activities(event_id,title,starts_at,links) VALUES(e1,'Briefing',t0,ARRAY['https://example.com/a']) RETURNING id INTO act1;
 -- 2. Links must be https
 failed:=false; BEGIN INSERT INTO public.event_activities(event_id,title,starts_at,links) VALUES(e1,'Malo',t0,ARRAY['http://example.com']); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 2 insecure link accepted'; END IF;
 -- 3. Another gym cannot create official activities
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
 failed:=false; BEGIN INSERT INTO public.event_activities(event_id,title,starts_at) VALUES(e1,'Intruso',t0); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 3 foreign gym created official activity'; END IF;
 -- 4. ...but can add its own gym activity to a published community event
 INSERT INTO public.event_activities(event_id,tenant_id,title,starts_at) VALUES(e1,tb,'Furgoneta B',t0) RETURNING id INTO act2;
 -- 5. Not on behalf of another gym, nor on a private event of another gym
 failed:=false; BEGIN INSERT INTO public.event_activities(event_id,tenant_id,title,starts_at) VALUES(e1,ta,'Suplantado',t0); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 5a activity for another gym'; END IF;
 failed:=false; BEGIN INSERT INTO public.event_activities(event_id,tenant_id,title,starts_at) VALUES(e2,tb,'En privado',t0); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 5b gym activity on private event'; END IF;
 SELECT count(*) INTO n FROM public.event_gym_activities(e1); IF n<>0 THEN RAISE EXCEPTION 'FAIL 5c non-owner read gym activities'; END IF;
 -- 6. Owner sees only official rows, plus gym/title/time of gym activities
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM public.event_activities WHERE event_id=e1; IF n<>1 THEN RAISE EXCEPTION 'FAIL 6a owner reads gym activity rows: %',n; END IF;
 SELECT * INTO r FROM public.event_gym_activities(e1); IF r.title<>'Furgoneta B' OR r.gym<>'Act B' THEN RAISE EXCEPTION 'FAIL 6b owner summary'; END IF;
 -- 7. Athlete of gym B without quota sees the official activity only
 PERFORM set_config('request.jwt.claims',json_build_object('sub',d,'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM public.event_activities WHERE event_id=e1; IF n<>1 THEN RAISE EXCEPTION 'FAIL 7 athlete without quota: %',n; END IF;
 -- 8. Answering needs «Voy» in the event
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true);
 failed:=false; BEGIN INSERT INTO public.event_activity_participants(activity_id,user_id,tenant_id,intent) VALUES(act1,m,ta,'going'); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 8a answered without going'; END IF;
 INSERT INTO public.event_participants(event_id,user_id,tenant_id,intent) VALUES(e1,m,ta,'going');
 INSERT INTO public.event_activity_participants(activity_id,user_id,tenant_id,intent,looking_for_partner,note) VALUES(act1,m,ta,'going',true,'Soy M');
 -- 8b. «Busco pareja» is dropped unless the activity allows it
 SELECT looking_for_partner INTO failed FROM public.event_activity_participants WHERE activity_id=act1 AND user_id=m; IF failed THEN RAISE EXCEPTION 'FAIL 8b partner kept on activity without pairs'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 UPDATE public.event_activities SET allow_partner=true WHERE id=act1;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'FAIL 8c owner could not allow partner: %',n; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true);
 UPDATE public.event_activity_participants SET looking_for_partner=true WHERE activity_id=act1 AND user_id=m;
 SELECT looking_for_partner INTO failed FROM public.event_activity_participants WHERE activity_id=act1 AND user_id=m; IF NOT failed THEN RAISE EXCEPTION 'FAIL 8d partner not saved when allowed'; END IF;
 -- 9. Cannot answer for someone else or join another gym's activity
 failed:=false; BEGIN INSERT INTO public.event_activity_participants(activity_id,user_id,tenant_id,intent) VALUES(act1,b,tb,'going'); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 9a answered for another user'; END IF;
 failed:=false; BEGIN INSERT INTO public.event_activity_participants(activity_id,user_id,tenant_id,intent) VALUES(act2,m,ta,'going'); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 9b joined another gym activity'; END IF;
 failed:=false; BEGIN INSERT INTO public.event_activity_participants(activity_id,user_id,tenant_id,intent) VALUES(act2,m,tb,'going'); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 9c joined through a gym they do not belong to'; END IF;
 -- 10. Names stay inside each gym; the count is global
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
 INSERT INTO public.event_participants(event_id,user_id,tenant_id,intent) VALUES(e1,b,tb,'going');
 INSERT INTO public.event_activity_participants(activity_id,user_id,tenant_id,intent) VALUES(act1,b,tb,'going');
 SELECT count(*) INTO n FROM public.activity_attendees(act1,tb); IF n<>1 THEN RAISE EXCEPTION 'FAIL 10a own roster: %',n; END IF;
 SELECT count(*) INTO n FROM public.activity_attendees(act1,ta); IF n<>0 THEN RAISE EXCEPTION 'FAIL 10b other gym roster leaked'; END IF;
 SELECT going INTO n FROM public.event_activity_info(e1) WHERE activity_id=act1; IF n<>2 THEN RAISE EXCEPTION 'FAIL 10c global count: %',n; END IF;
 SELECT count(*) INTO n FROM public.event_activity_participants; IF n<>1 THEN RAISE EXCEPTION 'FAIL 10d raw answers of others readable: %',n; END IF;
 -- 11. Hidden profile: anonymous, no note, still seeking partner
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 SELECT * INTO r FROM public.activity_attendees(act1,ta);
 IF r.full_name<>'Anónimo' OR r.note IS NOT NULL OR r.user_id IS NOT NULL OR NOT r.looking_for_partner THEN RAISE EXCEPTION 'FAIL 11 hidden attendee leaked'; END IF;
 -- 12. Delegates: only the owner names them, they edit but cannot delete
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
 failed:=false; BEGIN INSERT INTO public.event_activity_managers(activity_id,user_id) VALUES(act1,b); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 12a foreign gym named a delegate'; END IF;
 UPDATE public.event_activities SET title='Hack' WHERE id=act1; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'FAIL 12b foreign gym edited'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 failed:=false; BEGIN INSERT INTO public.event_activity_managers(activity_id,user_id) VALUES(act1,d); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 12c delegate from another gym'; END IF;
 INSERT INTO public.event_activity_managers(activity_id,user_id) VALUES(act1,m);
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true);
 UPDATE public.event_activities SET title='Briefing 9:00' WHERE id=act1; GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'FAIL 12d delegate could not edit'; END IF;
 DELETE FROM public.event_activities WHERE id=act1; GET DIAGNOSTICS n=ROW_COUNT; IF n<>0 THEN RAISE EXCEPTION 'FAIL 12e delegate deleted'; END IF;
 failed:=false; BEGIN INSERT INTO public.event_activity_managers(activity_id,user_id) VALUES(act1,a); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 12f delegate named another delegate'; END IF;
 -- 13. Hidden participant list keeps only the count for others
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 UPDATE public.event_activities SET show_participants=false WHERE id=act1;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM public.activity_attendees(act1,tb); IF n<>0 THEN RAISE EXCEPTION 'FAIL 13a hidden list shown'; END IF;
 SELECT going INTO n FROM public.event_activity_info(e1) WHERE activity_id=act1; IF n<>2 THEN RAISE EXCEPTION 'FAIL 13b count lost'; END IF;
 -- 14. Leaving the event clears activity answers
 UPDATE public.event_participants SET intent='interested' WHERE event_id=e1 AND user_id=b;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'FAIL 14a event answer not updated: %',n; END IF;
 SELECT count(*) INTO n FROM public.event_activity_participants WHERE user_id=b; IF n<>0 THEN RAISE EXCEPTION 'FAIL 14 answers kept after leaving'; END IF;
 EXECUTE 'reset role';
 RAISE EXCEPTION 'EVENT_ACTIVITIES_OK: 30 checks';
END $test$;
