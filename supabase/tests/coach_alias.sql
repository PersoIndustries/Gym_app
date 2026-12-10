-- Coach alias on classes; the final exception rolls back all fixtures.
-- Expected: COACH_ALIAS_OK: 7 checks.
DO $test$
DECLARE ta uuid:=gen_random_uuid(); tb uuid:=gen_random_uuid();
 a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); m uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 cls uuid; tpl uuid; t text; n integer; checks integer:=0;
BEGIN
 INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role)
 SELECT u,u||'@alias.test','{}','authenticated','authenticated' FROM unnest(ARRAY[a,c,m,b]) u;
 INSERT INTO public.tenants(id,name,slug) VALUES(ta,'Alias A','al-'||ta),(tb,'Alias B','al-'||tb);
 INSERT INTO public.tenant_settings(tenant_id) VALUES(ta),(tb) ON CONFLICT DO NOTHING;
 INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES(ta,a,'admin'),(ta,c,'coach'),(ta,m,'athlete'),(tb,b,'admin');
 UPDATE public.profiles SET full_name='Ana Ruiz', alias='Rocky', show_alias=true WHERE id=c;
 UPDATE public.profiles SET full_name='Admin Real', alias='Jefe', show_alias=false WHERE id=a;

 PERFORM set_config('request.jwt.claims', json_build_object('sub',m,'role','authenticated')::text, true);
 SELECT full_name INTO t FROM public.box_coaches(ta) WHERE user_id=c; IF t IS DISTINCT FROM 'Rocky' THEN RAISE EXCEPTION 'FAIL athlete sees %',t; END IF; checks:=checks+1;
 SELECT full_name INTO t FROM public.box_coaches(ta) WHERE user_id=a; IF t IS DISTINCT FROM 'Admin Real' THEN RAISE EXCEPTION 'FAIL alias off shows %',t; END IF; checks:=checks+1;
 PERFORM set_config('request.jwt.claims', json_build_object('sub',b,'role','authenticated')::text, true);
 SELECT count(*) INTO n FROM public.box_coaches(ta); IF n<>0 THEN RAISE EXCEPTION 'FAIL other gym reads coaches'; END IF; checks:=checks+1;
 PERFORM set_config('request.jwt.claims', json_build_object('sub',a,'role','authenticated')::text, true);
 SELECT full_name INTO t FROM public.box_coaches(ta) WHERE user_id=c; IF t IS DISTINCT FROM 'Rocky (Ana Ruiz)' THEN RAISE EXCEPTION 'FAIL staff sees %',t; END IF; checks:=checks+1;

 INSERT INTO public.classes(tenant_id,title,starts_at,ends_at,coach_id,coach_name) VALUES(ta,'WOD',now()+interval '2 day',now()+interval '2 day 1 hour',c,'Rocky (Ana Ruiz)') RETURNING id INTO cls;
 SELECT coach_name INTO t FROM public.classes WHERE id=cls; IF t IS DISTINCT FROM 'Rocky' THEN RAISE EXCEPTION 'FAIL class stores %',t; END IF; checks:=checks+1;
 UPDATE public.classes SET coach_id=a, coach_name='lo que sea' WHERE id=cls;
 SELECT coach_name INTO t FROM public.classes WHERE id=cls; IF t IS DISTINCT FROM 'Admin Real' THEN RAISE EXCEPTION 'FAIL reassigned class stores %',t; END IF; checks:=checks+1;
 INSERT INTO public.class_templates(tenant_id,title,weekday,start_time,coach_id,coach_name) VALUES(ta,'WOD',1,'18:00',c,'Ana Ruiz') RETURNING id INTO tpl;
 SELECT coach_name INTO t FROM public.class_templates WHERE id=tpl; IF t IS DISTINCT FROM 'Rocky' THEN RAISE EXCEPTION 'FAIL template stores %',t; END IF; checks:=checks+1;

 RAISE EXCEPTION 'COACH_ALIAS_OK: % checks', checks;
END $test$;
