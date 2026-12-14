-- Feedback plataforma: permiso, rate y RLS admin. Esperado: APP_FEEDBACK_OK.
-- Ejecutar SOLO tras la migración (no en el mismo script): el RAISE final hace rollback.
do $test$
declare
  t uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  athlete uuid := gen_random_uuid();
  stranger uuid := gen_random_uuid();
  super_id uuid := gen_random_uuid();
  p uuid := gen_random_uuid();
  fid uuid;
  n int;
  checks int := 0;
  blocked boolean;
begin
  insert into auth.users(id, email, raw_user_meta_data, aud, role) values
    (admin_id, 'admin-fb-' || admin_id || '@test.invalid', '{"full_name":"Admin FB"}', 'authenticated', 'authenticated'),
    (athlete, 'ath-fb-' || athlete || '@test.invalid', '{"full_name":"Athlete FB"}', 'authenticated', 'authenticated'),
    (stranger, 'str-fb-' || stranger || '@test.invalid', '{"full_name":"Stranger FB"}', 'authenticated', 'authenticated'),
    (super_id, 'super-fb-' || super_id || '@test.invalid', '{"full_name":"Super FB"}', 'authenticated', 'authenticated');
  insert into public.tenants(id, name, slug) values (t, 'Feedback Box', 'fb-' || left(t::text, 8));
  insert into public.tenant_members(tenant_id, user_id, role) values (t, admin_id, 'admin'), (t, athlete, 'athlete');
  insert into public.membership_plans(id, tenant_id, name, allowed_weekdays) values (p, t, 'Plan', array[0,1,2,3,4,5,6]);
  insert into public.user_memberships(tenant_id, user_id, plan_id, starts_on) values (t, athlete, p, current_date), (t, admin_id, p, current_date);
  insert into public.platform_roles(user_id, role) values (super_id, 'super_admin');

  -- Extraño sin gym no puede enviar
  perform set_config('request.jwt.claims', json_build_object('sub', stranger, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  blocked := false;
  begin perform public.submit_app_feedback('Título', 'Cuerpo de la idea', 'idea', null, '0.3.2'); exception when others then blocked := true; end;
  if not blocked then raise exception 'FAIL stranger submits'; end if;
  checks := checks + 1;
  execute 'reset role';

  -- Atleta miembro envía idea
  perform set_config('request.jwt.claims', json_build_object('sub', athlete, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  fid := public.submit_app_feedback('Mejor calendario', 'Quiero filtros por sala', 'idea', t, '0.3.2');
  if fid is null then raise exception 'FAIL member submit'; end if;
  checks := checks + 1;

  -- Atleta no lee la tabla directamente
  blocked := false;
  begin select count(*) into n from public.app_feedback; if n > 0 then null; end if; exception when others then blocked := true; end;
  select count(*) into n from public.app_feedback;
  if n <> 0 then raise exception 'FAIL athlete reads feedback'; end if;
  checks := checks + 1;

  -- Tipo inválido
  blocked := false;
  begin perform public.submit_app_feedback('X', 'Detalle suficiente', 'other', t, null); exception when others then blocked := true; end;
  if not blocked then raise exception 'FAIL bad kind'; end if;
  checks := checks + 1;

  -- Tenant ajeno
  blocked := false;
  begin perform public.submit_app_feedback('X', 'Detalle suficiente', 'bug', gen_random_uuid(), null); exception when others then blocked := true; end;
  if not blocked then raise exception 'FAIL foreign tenant'; end if;
  checks := checks + 1;
  execute 'reset role';

  -- Super admin lee y actualiza
  perform set_config('request.jwt.claims', json_build_object('sub', super_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.app_feedback where id = fid;
  if n <> 1 then raise exception 'FAIL admin cannot read'; end if;
  checks := checks + 1;
  update public.app_feedback set status = 'read' where id = fid;
  if not found then raise exception 'FAIL admin cannot update'; end if;
  checks := checks + 1;
  delete from public.app_feedback where id = fid;
  if not found then raise exception 'FAIL admin cannot delete'; end if;
  checks := checks + 1;
  execute 'reset role';

  -- Platform staff sin gym puede enviar
  perform set_config('request.jwt.claims', json_build_object('sub', super_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  fid := public.submit_app_feedback('Bug consola', 'Falla el badge', 'bug', null, '0.3.2');
  if fid is null then raise exception 'FAIL platform submit'; end if;
  checks := checks + 1;
  execute 'reset role';

  raise exception 'APP_FEEDBACK_OK: % checks', checks;
end $test$;
