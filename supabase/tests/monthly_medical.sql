-- Monthly class cap (calendar month, Europe/Madrid) and private health notes; the final exception rolls back all fixtures.
-- Expected: MONTHLY_MEDICAL_OK: 16 checks.
DO $test$
DECLARE ta uuid:=gen_random_uuid(); tb uuid:=gen_random_uuid();
 a uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); m uuid:=gen_random_uuid(); m2 uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
 p uuid:=gen_random_uuid(); c1 uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid(); c3 uuid:=gen_random_uuid(); c4 uuid:=gen_random_uuid();
 d date:=(date_trunc('month',now() at time zone 'Europe/Madrid')+interval '2 months')::date;
 n integer; blocked boolean; why text; checks integer:=0;
BEGIN
 INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role)
 SELECT u,u||'@monthly.test','{}','authenticated','authenticated' FROM unnest(ARRAY[a,c,m,m2,b]) u;
 INSERT INTO public.tenants(id,name,slug) VALUES(ta,'Monthly A','mo-'||ta),(tb,'Monthly B','mo-'||tb);
 INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES(ta,a,'admin'),(ta,c,'coach'),(ta,m,'athlete'),(ta,m2,'athlete'),(tb,b,'admin');

 -- 1. A negative monthly cap is rejected.
 blocked:=false; BEGIN INSERT INTO public.membership_plans(tenant_id,name,price_cents,allowed_weekdays,monthly_class_limit) VALUES(ta,'Bad',0,array[0,1,2,3,4,5,6],-1); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'FAIL negative monthly cap accepted'; END IF; checks:=checks+1;

 INSERT INTO public.membership_plans(id,tenant_id,name,price_cents,allowed_weekdays,monthly_class_limit) VALUES(p,ta,'Dos al mes',0,array[0,1,2,3,4,5,6],2);
 INSERT INTO public.user_memberships(tenant_id,user_id,plan_id,starts_on) VALUES(ta,m,p,current_date),(ta,m2,p,current_date);
 INSERT INTO public.classes(id,tenant_id,title,starts_at,ends_at,capacity) VALUES
  (c1,ta,'M1',((d+4)+time '10:00') at time zone 'Europe/Madrid',((d+4)+time '11:00') at time zone 'Europe/Madrid',10),
  (c2,ta,'M2',((d+11)+time '10:00') at time zone 'Europe/Madrid',((d+11)+time '11:00') at time zone 'Europe/Madrid',10),
  (c3,ta,'M3',((d+18)+time '10:00') at time zone 'Europe/Madrid',((d+18)+time '11:00') at time zone 'Europe/Madrid',10),
  (c4,ta,'Next month',(((d+interval '1 month')::date+4)+time '10:00') at time zone 'Europe/Madrid',(((d+interval '1 month')::date+4)+time '11:00') at time zone 'Europe/Madrid',10);

 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
 -- 2. The cap of 2 allows two bookings and blocks the third in the same month.
 PERFORM public.book_class(c1,'going'); PERFORM public.book_class(c2,'going');
 blocked:=false; BEGIN PERFORM public.book_class(c3,'going'); EXCEPTION WHEN OTHERS THEN blocked:=true; why:=sqlerrm; END;
 IF NOT blocked OR why NOT LIKE '%mensual%' THEN RAISE EXCEPTION 'FAIL third class in month: %',why; END IF; checks:=checks+1;
 -- 3. The next calendar month starts a fresh allowance.
 PERFORM public.book_class(c4,'going'); checks:=checks+1;
 EXECUTE 'reset role';

 -- 4. A no-show still spends the class.
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 UPDATE public.class_enrollments SET attended=false WHERE class_id=c1 AND user_id=m;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
 blocked:=false; BEGIN PERFORM public.book_class(c3,'going'); EXCEPTION WHEN OTHERS THEN blocked:=true; why:=sqlerrm; END;
 IF NOT blocked OR why NOT LIKE '%mensual%' THEN RAISE EXCEPTION 'FAIL no-show freed a class: %',why; END IF; checks:=checks+1;
 -- 5. «No voy» gives the class back.
 PERFORM public.book_class(c2,'not_going'); PERFORM public.book_class(c3,'going'); checks:=checks+1;
 EXECUTE 'reset role';
 -- 6. A class cancelled by the gym gives the class back.
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 UPDATE public.classes SET status='cancelled' WHERE id=c1;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
 PERFORM public.book_class(c2,'going'); checks:=checks+1;

 -- 7. A member writes and reads their own health note.
 INSERT INTO public.member_health_notes(user_id,notes) VALUES(m,'  Hombro derecho operado  ');
 SELECT count(*) INTO n FROM public.member_health_notes WHERE user_id=m AND notes='Hombro derecho operado'; IF n<>1 THEN RAISE EXCEPTION 'FAIL own note readback'; END IF; checks:=checks+1;
 -- 8. Nobody writes a note for someone else.
 blocked:=false; BEGIN INSERT INTO public.member_health_notes(user_id,notes) VALUES(m2,'hack'); EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'FAIL note written for another member'; END IF; checks:=checks+1;
 -- 9. Notes are limited to 500 characters and cannot be blank.
 blocked:=false; BEGIN UPDATE public.member_health_notes SET notes=repeat('x',501) WHERE user_id=m; EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'FAIL 501 characters accepted'; END IF;
 blocked:=false; BEGIN UPDATE public.member_health_notes SET notes='   ' WHERE user_id=m; EXCEPTION WHEN OTHERS THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'FAIL blank note accepted'; END IF; checks:=checks+1;
 EXECUTE 'reset role';

 -- 10-11. Another athlete of the same gym neither reads nor changes it.
 PERFORM set_config('request.jwt.claims',json_build_object('sub',m2,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
 SELECT count(*) INTO n FROM public.member_health_notes; IF n<>0 THEN RAISE EXCEPTION 'FAIL athlete reads % notes',n; END IF; checks:=checks+1;
 UPDATE public.member_health_notes SET notes='x' WHERE user_id=m; DELETE FROM public.member_health_notes WHERE user_id=m;
 EXECUTE 'reset role';
 SELECT count(*) INTO n FROM public.member_health_notes WHERE user_id=m AND notes='Hombro derecho operado'; IF n<>1 THEN RAISE EXCEPTION 'FAIL athlete changed a note'; END IF; checks:=checks+1;

 -- 12-13. Coach and admin of the gym read it, but cannot edit it.
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
 SELECT count(*) INTO n FROM public.member_health_notes WHERE user_id=m; IF n<>1 THEN RAISE EXCEPTION 'FAIL coach cannot read'; END IF; checks:=checks+1;
 UPDATE public.member_health_notes SET notes='edited by coach' WHERE user_id=m;
 EXECUTE 'reset role';
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
 SELECT count(*) INTO n FROM public.member_health_notes WHERE user_id=m AND notes='Hombro derecho operado'; IF n<>1 THEN RAISE EXCEPTION 'FAIL admin cannot read or coach edited'; END IF; checks:=checks+1;
 EXECUTE 'reset role';

 -- 14. Staff of another gym sees nothing.
 PERFORM set_config('request.jwt.claims',json_build_object('sub',b,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
 SELECT count(*) INTO n FROM public.member_health_notes; IF n<>0 THEN RAISE EXCEPTION 'FAIL other gym reads % notes',n; END IF; checks:=checks+1;
 EXECUTE 'reset role';

 -- 15. A suspended coach loses access.
 PERFORM set_config('request.jwt.claims',json_build_object('sub',a,'role','authenticated')::text,true);
 UPDATE public.tenant_members SET status='suspended' WHERE tenant_id=ta AND user_id=c;
 PERFORM set_config('request.jwt.claims',json_build_object('sub',c,'role','authenticated')::text,true); EXECUTE 'set local role authenticated';
 SELECT count(*) INTO n FROM public.member_health_notes; IF n<>0 THEN RAISE EXCEPTION 'FAIL suspended coach reads % notes',n; END IF; checks:=checks+1;
 EXECUTE 'reset role';

 -- 16. Signed-out visitors have no access at all.
 PERFORM set_config('request.jwt.claims','{"role":"anon"}',true); EXECUTE 'set local role anon';
 blocked:=false; BEGIN SELECT count(*) INTO n FROM public.member_health_notes; EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
 EXECUTE 'reset role';
 IF NOT blocked THEN RAISE EXCEPTION 'FAIL anon can query notes'; END IF; checks:=checks+1;

 RAISE EXCEPTION 'MONTHLY_MEDICAL_OK: % checks', checks;
END $test$;
