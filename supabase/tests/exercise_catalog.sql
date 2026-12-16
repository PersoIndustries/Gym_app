-- Catálogo plataforma + vínculos + ocultación.
-- Esperado: ERROR "EXERCISE_CATALOG_OK: N checks". Cualquier otro error = fallo.
do $test$
declare
  t uuid := gen_random_uuid();
  ath uuid := gen_random_uuid();
  adm uuid := gen_random_uuid();
  act uuid := gen_random_uuid();
  pe uuid;
  te uuid := gen_random_uuid();
  n int; checks int := 0; blocked boolean;
begin
  insert into auth.users(id, email, aud, role) values
    (ath, 'ex_ath@iso.test', 'authenticated', 'authenticated'),
    (adm, 'ex_adm@iso.test', 'authenticated', 'authenticated');
  insert into public.tenants(id, name, slug) values (t, 'Ex Cat', 'ex-cat-' || left(t::text, 8));
  insert into public.tenant_members(tenant_id, user_id, role) values (t, ath, 'athlete'), (t, adm, 'admin');
  insert into public.activity_types(id, tenant_id, name) values (act, t, 'WOD');

  select id into pe from public.exercises where tenant_id is null order by name limit 1;
  if pe is null then raise exception 'FAIL sin ejercicios de plataforma'; end if;
  checks := checks + 1;

  -- Atleta ve catálogo plataforma
  perform set_config('request.jwt.claims', json_build_object('sub', ath, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.exercises where id = pe;
  if n <> 1 then raise exception 'FAIL atleta no ve ejercicio plataforma'; end if;
  checks := checks + 1;

  -- Atleta no puede ocultar
  blocked := false;
  begin
    insert into public.tenant_hidden_exercises(tenant_id, exercise_id) values (t, pe);
  exception when others then blocked := true;
  end;
  if not blocked then raise exception 'FAIL atleta oculta ejercicio plataforma'; end if;
  checks := checks + 1;

  execute 'reset role';

  -- Admin oculta y vincula
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  insert into public.tenant_hidden_exercises(tenant_id, exercise_id) values (t, pe);
  select count(*) into n from public.tenant_hidden_exercises where tenant_id = t and exercise_id = pe;
  if n <> 1 then raise exception 'FAIL admin no oculta'; end if;
  checks := checks + 1;

  insert into public.exercises(id, tenant_id, name, category, uses_load, unit, description)
  values (te, t, 'Custom Ex', 'metcon', false, 'reps', 'Explicación de prueba');
  insert into public.exercise_activity_types(tenant_id, exercise_id, activity_type_id) values (t, te, act);
  insert into public.exercise_activity_types(tenant_id, exercise_id, activity_type_id) values (t, pe, act);
  select count(*) into n from public.exercise_activity_types where tenant_id = t;
  if n <> 2 then raise exception 'FAIL vínculos actividad'; end if;
  checks := checks + 1;

  -- No se puede ocultar ejercicio propio del box
  blocked := false;
  begin
    insert into public.tenant_hidden_exercises(tenant_id, exercise_id) values (t, te);
  exception when others then blocked := true;
  end;
  if not blocked then raise exception 'FAIL permitió ocultar ejercicio del box'; end if;
  checks := checks + 1;

  delete from public.tenant_hidden_exercises where tenant_id = t and exercise_id = pe;
  execute 'reset role';

  raise exception 'EXERCISE_CATALOG_OK: % checks', checks;
end $test$;
