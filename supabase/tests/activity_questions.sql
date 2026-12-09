-- Final exception rolls back fixtures; expected ACTIVITY_QUESTIONS_OK.
DO $test$
DECLARE
 ta uuid:=gen_random_uuid(); tb uuid:=gen_random_uuid();
 a uuid:=gen_random_uuid(); m uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); p uuid:=gen_random_uuid();
 ev uuid; act uuid; plan uuid; n integer; r record; failed boolean;
BEGIN
 INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role)
 SELECT u,u||'@questions.test','{}','authenticated','authenticated' FROM unnest(ARRAY[a,m,b,p]) u;
 INSERT INTO public.tenants(id,name,slug) VALUES(ta,'Questions A','q-'||ta),(tb,'Questions B','q-'||tb);
 INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES(ta,a,'admin'),(ta,m,'athlete'),(tb,b,'admin');
 INSERT INTO public.membership_plans(tenant_id,name) VALUES(ta,'Questions plan') RETURNING id INTO plan;
 INSERT INTO public.user_memberships(tenant_id,user_id,plan_id) VALUES(ta,m,plan);
 INSERT INTO public.platform_roles(user_id,role) VALUES(p,'super_admin');
 UPDATE public.profiles SET hide_attendance=true WHERE id=m;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 INSERT INTO public.community_events(tenant_id,scope,title,starts_at,ends_at,status)
 VALUES(ta,'community','Questions',now()+interval '10 days',now()+interval '11 days','published') RETURNING id INTO ev;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true);
 UPDATE public.community_events SET status='published' WHERE id=ev;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 EXECUTE 'set local role authenticated';
 INSERT INTO public.event_activities(event_id,title,starts_at,question)
 VALUES(ev,'Furgoneta',now()+interval '10 days','¿Cuántas plazas tienes?') RETURNING id INTO act;
 INSERT INTO public.event_activity_managers(activity_id,user_id) VALUES(act,a),(act,m);
 SELECT count(*) INTO n FROM public.activity_managers(ev) WHERE activity_id=act;
 IF n<>2 THEN RAISE EXCEPTION 'FAIL multiple managers: %',n; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM public.activity_managers(ev) WHERE activity_id=act;
 IF n<>0 THEN RAISE EXCEPTION 'FAIL foreign manager identities'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true);
 INSERT INTO public.event_participants(event_id,user_id,tenant_id,intent) VALUES(ev,m,ta,'going');
 INSERT INTO public.event_activity_participants(activity_id,user_id,tenant_id,intent,answer) VALUES(act,m,ta,'going','  2 plazas  ');
 SELECT answer INTO r FROM public.event_activity_participants WHERE activity_id=act AND user_id=m;
 IF r.answer IS DISTINCT FROM '2 plazas' THEN RAISE EXCEPTION 'FAIL answer persisted'; END IF;
 UPDATE public.event_activities SET description='Gestionado por delegado' WHERE id=act;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'FAIL manager edit'; END IF;
 SELECT * INTO r FROM public.activity_attendees(act,ta);
 IF r.answer IS DISTINCT FROM '2 plazas' THEN RAISE EXCEPTION 'FAIL own answer'; END IF;
 failed:=false;
 BEGIN UPDATE public.event_activity_participants SET answer=repeat('x',301) WHERE activity_id=act AND user_id=m;
 EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL answer length'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 SELECT * INTO r FROM public.activity_attendees(act,ta);
 IF r.full_name IS DISTINCT FROM 'Anónimo' OR r.answer IS NOT NULL THEN RAISE EXCEPTION 'FAIL private answer'; END IF;
 -- Exportación: quien gestiona recibe la respuesta sin identidad; otro gimnasio no recibe nada.
 SELECT * INTO r FROM public.activity_answers(act);
 IF r.full_name IS DISTINCT FROM 'Anónimo' OR r.answer IS DISTINCT FROM '2 plazas' OR r.gym IS DISTINCT FROM 'Questions A' THEN RAISE EXCEPTION 'FAIL export answers'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true);
 SELECT count(*) INTO n FROM public.activity_answers(act);
 IF n<>0 THEN RAISE EXCEPTION 'FAIL foreign export'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 failed:=false;
 BEGIN UPDATE public.event_activities SET question=repeat('x',201) WHERE id=act;
 EXCEPTION WHEN OTHERS THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'FAIL question length'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true);
 UPDATE public.event_activity_participants SET intent='not_going',answer='3 plazas' WHERE activity_id=act AND user_id=m;
 SELECT answer INTO r FROM public.event_activity_participants WHERE activity_id=act AND user_id=m;
 IF r.answer IS NOT NULL THEN RAISE EXCEPTION 'FAIL declined answer'; END IF;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 UPDATE public.event_activities SET question=null WHERE id=act;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true);
 UPDATE public.event_activity_participants SET intent='going',answer='3 plazas' WHERE activity_id=act AND user_id=m;
 SELECT answer INTO r FROM public.event_activity_participants WHERE activity_id=act AND user_id=m;
 IF r.answer IS NOT NULL THEN RAISE EXCEPTION 'FAIL answer without question'; END IF;
 EXECUTE 'reset role';
 RAISE EXCEPTION 'ACTIVITY_QUESTIONS_OK: 12 checks';
END $test$;