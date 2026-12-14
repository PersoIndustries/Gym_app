-- Invitados en clase: permiso, aforo, mínimo y waitlist. Esperado: CLASS_GUESTS_OK.
do $test$
declare
  t uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  athlete uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  p uuid := gen_random_uuid();
  gid uuid;
  st text;
  n int;
  checks int := 0;
  blocked boolean;
  s timestamptz := ((current_date + 2)::text || ' 18:00:00 Europe/Madrid')::timestamptz;
begin
  insert into auth.users(id, email, raw_user_meta_data, aud, role) values
    (admin_id, 'admin-guest-' || admin_id || '@test.invalid', '{"full_name":"Admin Guest"}', 'authenticated', 'authenticated'),
    (athlete, 'ath-guest-' || athlete || '@test.invalid', '{"full_name":"Athlete Guest"}', 'authenticated', 'authenticated');
  insert into public.tenants(id, name, slug) values (t, 'Guest Box', 'guest-' || left(t::text, 8));
  insert into public.tenant_members(tenant_id, user_id, role) values (t, admin_id, 'admin'), (t, athlete, 'athlete');
  insert into public.membership_plans(id, tenant_id, name, allowed_weekdays) values (p, t, 'Plan', array[0,1,2,3,4,5,6]);
  insert into public.user_memberships(tenant_id, user_id, plan_id, starts_on) values (t, athlete, p, current_date), (t, admin_id, p, current_date);
  insert into public.classes(id, tenant_id, title, starts_at, ends_at, capacity, min_attendees, cancel_hours_before)
  values (c, t, 'WOD Guest', s, s + interval '1 hour', 1, 2, 4);

  -- Socio no puede añadir invitado
  perform set_config('request.jwt.claims', json_build_object('sub', athlete, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  blocked := false;
  begin perform public.add_class_guest(c, 'Ana', 'Prueba'); exception when others then blocked := true; end;
  if not blocked then raise exception 'FAIL athlete adds guest'; end if;
  checks := checks + 1;
  execute 'reset role';

  -- Admin añade invitado (ocupa la única plaza)
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  st := public.add_class_guest(c, 'Ana Visitante', 'Open day');
  if st <> 'booked' then raise exception 'FAIL guest not booked'; end if;
  checks := checks + 1;

  -- Segunda plaza llena → waitlist
  st := public.add_class_guest(c, 'Luis', 'Amigo de Ana');
  if st <> 'waitlist' then raise exception 'FAIL guest waitlist'; end if;
  checks := checks + 1;

  select count(*) into n from public.class_guests_list(c) where note is not null;
  if n <> 2 then raise exception 'FAIL staff cannot see notes'; end if;
  checks := checks + 1;

  -- Cuenta para mínimo: 1 booked guest < min 2 → cancelaría
  if public.class_booked_spots(c) <> 1 then raise exception 'FAIL booked spots'; end if;
  checks := checks + 1;

  -- Quitar invitado booked promociona waitlist
  select id into gid from public.class_guests where class_id = c and status = 'booked' limit 1;
  perform public.remove_class_guest(gid);
  select count(*) into n from public.class_guests where class_id = c and status = 'booked' and full_name = 'Luis';
  if n <> 1 then raise exception 'FAIL promote guest waitlist'; end if;
  checks := checks + 1;

  -- Nota obligatoria
  blocked := false;
  begin perform public.add_class_guest(c, 'Sin nota', '   '); exception when others then blocked := true; end;
  if not blocked then raise exception 'FAIL empty note allowed'; end if;
  checks := checks + 1;

  execute 'reset role';
  -- Atleta ve lista sin notas
  perform set_config('request.jwt.claims', json_build_object('sub', athlete, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.class_guests_list(c) where note is not null;
  if n <> 0 then raise exception 'FAIL athlete sees guest notes'; end if;
  checks := checks + 1;
  select count(*) into n from public.class_guests_list(c);
  if n <> 1 then raise exception 'FAIL athlete cannot see guests'; end if;
  checks := checks + 1;

  execute 'reset role';
  raise exception 'CLASS_GUESTS_OK: % checks', checks;
end $test$;
