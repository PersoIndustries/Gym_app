-- Final exception rolls back all fixtures; expected EVENT_LEVELS_OK.
DO $test$
DECLARE
 ta uuid:=gen_random_uuid(); tb uuid:=gen_random_uuid();
 a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); m uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); p uuid:=gen_random_uuid();
 e1 uuid; e2 uuid; e3 uuid; e4 uuid; e5 uuid; s text; n integer; failed boolean; r record;
 t0 timestamptz:=now()+interval '10 days'; t1 timestamptz:=now()+interval '11 days';
BEGIN
 INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role)
  SELECT u,u||'@events.test','{}','authenticated','authenticated' FROM unnest(ARRAY[a,c,m,b,p]) u;
 INSERT INTO public.tenants(id,name,slug) VALUES(ta,'Ev A','ev-'||ta),(tb,'Ev B','ev-'||tb);
 INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES(ta,a,'admin'),(ta,c,'coach'),(ta,m,'athlete'),(tb,b,'admin');
 INSERT INTO public.platform_roles(user_id,role) VALUES(p,'super_admin');
 UPDATE public.profiles SET hide_attendance=true WHERE id=m;

 -- 1. Gym admin cannot publish straight to the community
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 INSERT INTO public.community_events(tenant_id,scope,title,starts_at,ends_at,status) VALUES(ta,'community','Gym general',t0,t1,'published') RETURNING id,status INTO e1,s;
 IF s<>'review' THEN RAISE EXCEPTION 'FAIL 1 gym community must wait for review: %',s; END IF;
 -- 2. Private gym event publishes directly
 INSERT INTO public.community_events(tenant_id,scope,title,starts_at,ends_at,status) VALUES(ta,'box','Privado',t0,t1,'published') RETURNING id,status INTO e2,s;
 IF s<>'published' THEN RAISE EXCEPTION 'FAIL 2 private event: %',s; END IF;
 -- 3. Coach proposal waits for gym, then for platform
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'role','authenticated')::text,true);
 INSERT INTO public.community_events(tenant_id,scope,title,starts_at,ends_at,status) VALUES(ta,'community','Propuesta',t0,t1,'published') RETURNING id,status INTO e3,s;
 IF s<>'pending' THEN RAISE EXCEPTION 'FAIL 3a coach proposal: %',s; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 UPDATE public.community_events SET status='published' WHERE id=e3 RETURNING status INTO s;
 IF s<>'review' THEN RAISE EXCEPTION 'FAIL 3b gym approval must go to platform review: %',s; END IF;
 -- 4. Platform approves
 PERFORM set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
 UPDATE public.community_events SET status='published' WHERE id=e1 RETURNING status INTO s;
 IF s<>'published' THEN RAISE EXCEPTION 'FAIL 4 platform approval: %',s; END IF;
 -- 5. Approved gym event stays published when its gym edits it
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 UPDATE public.community_events SET title='Gym general v2' WHERE id=e1 RETURNING status INTO s;
 IF s<>'published' THEN RAISE EXCEPTION 'FAIL 5 edit approved: %',s; END IF;
 -- 6. Private -> community needs review
 UPDATE public.community_events SET scope='community' WHERE id=e2 RETURNING status INTO s;
 IF s<>'review' THEN RAISE EXCEPTION 'FAIL 6 private to community: %',s; END IF;
 -- 7. External event: review, then ownerless once published
 INSERT INTO public.community_events(tenant_id,scope,origin,title,starts_at,ends_at,status) VALUES(ta,'community','external','HYROX test',t0,t1,'published') RETURNING id,status INTO e4,s;
 IF s<>'review' THEN RAISE EXCEPTION 'FAIL 7a external request: %',s; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
 UPDATE public.community_events SET status='published' WHERE id=e4;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 failed:=false; BEGIN UPDATE public.community_events SET title='hack' WHERE id=e4; EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 7b gym edited published external event'; END IF;
 -- 8. Invalid levels
 failed:=false; BEGIN INSERT INTO public.community_events(tenant_id,scope,origin,title,starts_at,ends_at) VALUES(ta,'community','official','x',t0,t1); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 8a official with gym'; END IF;
 failed:=false; BEGIN INSERT INTO public.community_events(tenant_id,scope,origin,title,starts_at,ends_at) VALUES(ta,'box','external','x',t0,t1); EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL 8b private external'; END IF;
 -- 9. Platform event without gym is never a gym event
 PERFORM set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
 INSERT INTO public.community_events(tenant_id,scope,title,starts_at,ends_at,status) VALUES(null,'community','Plataforma',t0,t1,'published') RETURNING id,origin INTO e5,s;
 IF s<>'external' THEN RAISE EXCEPTION 'FAIL 9 platform origin: %',s; END IF;
 -- 10. Participants: global count, roster only for own gym, hidden profile hides note
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true);
 INSERT INTO public.event_participants(event_id,user_id,tenant_id,intent,looking_for_partner,note) VALUES(e1,m,ta,'going',true,'Soy M, busco pareja');
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
 INSERT INTO public.event_participants(event_id,user_id,tenant_id,intent) VALUES(e1,b,tb,'going');
 IF public.event_going_count(e1)<>2 THEN RAISE EXCEPTION 'FAIL 10a global count: %',public.event_going_count(e1); END IF;
 SELECT count(*) INTO n FROM public.event_attendees(e1,tb); IF n<>1 THEN RAISE EXCEPTION 'FAIL 10b own gym roster: %',n; END IF;
 SELECT count(*) INTO n FROM public.event_attendees(e1,ta); IF n<>0 THEN RAISE EXCEPTION 'FAIL 10c other gym roster leaked: %',n; END IF;
 IF public.event_going_count(e3)<>0 OR public.event_going_count(e2)<>0 THEN RAISE EXCEPTION 'FAIL 10d count of unapproved event'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 SELECT * INTO r FROM public.event_attendees(e1,ta);
 IF r.full_name<>'Anónimo' OR r.note IS NOT NULL OR r.user_id IS NOT NULL OR NOT r.looking_for_partner THEN RAISE EXCEPTION 'FAIL 10e hidden attendee leaked'; END IF;
 -- 11. Signed-out visitors only count approved community events
 PERFORM set_config('request.jwt.claims','{"role":"anon"}',true);
 IF public.event_going_count(e1)<>2 OR public.event_going_count(e2)<>0 THEN RAISE EXCEPTION 'FAIL 11 anon count'; END IF;
 RAISE EXCEPTION 'EVENT_LEVELS_OK: 17 checks';
END $test$;
