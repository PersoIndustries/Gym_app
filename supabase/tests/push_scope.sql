-- Final exception rolls back all fixtures; expected PUSH_SCOPE_OK.
DO $test$
DECLARE
 ta uuid:=gen_random_uuid(); tb uuid:=gen_random_uuid();
 ua uuid:=gen_random_uuid(); ub uuid:=gen_random_uuid(); uc uuid:=gen_random_uuid();
 n integer;
BEGIN
 INSERT INTO auth.users(id,email,raw_user_meta_data,aud,role) VALUES
 (ua,ua||'@scope.test','{}','authenticated','authenticated'),
 (ub,ub||'@scope.test','{}','authenticated','authenticated'),
 (uc,uc||'@scope.test','{}','authenticated','authenticated');
 INSERT INTO public.tenants(id,name,slug) VALUES(ta,'Scope A','scope-'||ta),(tb,'Scope B','scope-'||tb);
 INSERT INTO public.tenant_members(tenant_id,user_id,role) VALUES(ta,ua,'admin'),(tb,ub,'admin'),(ta,uc,'admin');
 INSERT INTO public.notifications(user_id,tenant_id,kind,title,body,dedupe_key) VALUES
 (ua,ta,'class_reminder','A','A','scope-a'),(ub,tb,'class_reminder','B','B','scope-b'),(uc,ta,'wod_published','C','C','scope-c');
 SELECT count(*) INTO n FROM public.claim_user_notifications(ua,200);
 IF n<>2 THEN RAISE EXCEPTION 'FAIL immediate tenant scope'; END IF;
 IF EXISTS(SELECT 1 FROM public.notifications WHERE user_id=ub AND claimed_at IS NOT NULL) THEN RAISE EXCEPTION 'FAIL claimed other gym'; END IF;
 UPDATE public.tenant_members SET status='suspended' WHERE user_id=ua;
 UPDATE public.notifications SET claimed_at=NULL WHERE tenant_id=ta;
 SELECT count(*) INTO n FROM public.claim_user_notifications(ua,200);
 IF n<>1 THEN RAISE EXCEPTION 'FAIL suspended actor tenant scope'; END IF;
 RAISE EXCEPTION 'PUSH_SCOPE_OK: 3 checks';
END $test$;