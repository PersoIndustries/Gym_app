-- Clases en un espacio reservable bloquean franjas de reserva.
do $test$
declare
  t uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  athlete uuid := gen_random_uuid();
  f uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  p uuid := gen_random_uuid();
  s timestamptz := ((current_date + 3)::text || ' 10:00:00 Europe/Madrid')::timestamptz;
  blocked boolean;
  n int;
  checks int := 0;
begin
  insert into auth.users(id, email, raw_user_meta_data, aud, role)
  values
    (admin_id, 'admin-' || admin_id || '@test.invalid', '{"full_name":"Admin"}', 'authenticated', 'authenticated'),
    (athlete, 'athlete-' || athlete || '@test.invalid', '{"full_name":"Athlete"}', 'authenticated', 'authenticated');
  insert into public.tenants(id, name, slug) values (t, 'Class blocks', 'cb-' || t);
  insert into public.tenant_members(tenant_id, user_id, role) values (t, admin_id, 'admin'), (t, athlete, 'athlete');
  insert into public.tenant_settings(tenant_id, facilities_enabled) values (t, true);
  insert into public.membership_plans(id, tenant_id, name, allowed_weekdays, facility_windows, facility_booking_enabled)
  values (p, t, 'Full', array[0,1,2,3,4,5,6],
    '[{"weekday":0,"from":"07:00","to":"22:00"},{"weekday":1,"from":"07:00","to":"22:00"},{"weekday":2,"from":"07:00","to":"22:00"},{"weekday":3,"from":"07:00","to":"22:00"},{"weekday":4,"from":"07:00","to":"22:00"},{"weekday":5,"from":"07:00","to":"22:00"},{"weekday":6,"from":"07:00","to":"22:00"}]',
    true);
  insert into public.user_memberships(tenant_id, user_id, plan_id, starts_on) values (t, athlete, p, current_date);
  insert into public.facilities(id, tenant_id, name, kind, slot_minutes, approval_required, reservable, active)
  values (f, t, 'Padel', 'padel', 60, false, true, true);
  insert into public.classes(id, tenant_id, title, starts_at, ends_at, capacity, facility_id, status)
  values (c, t, 'Padel class', s, s + interval '1 hour', 8, f, 'scheduled');

  perform set_config('request.jwt.claims', json_build_object('sub', athlete, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  select count(*) into n from public.facility_availability(f, s - interval '1 hour', s + interval '2 hour') where status = 'class';
  if n < 1 then raise exception 'FAIL class not in availability'; end if;
  checks := checks + 1;

  blocked := false;
  begin
    perform public.request_facility(f, s);
  exception when others then
    blocked := true;
  end;
  if not blocked then raise exception 'FAIL booked over class'; end if;
  checks := checks + 1;

  -- Franja libre tras la clase
  perform public.request_facility(f, s + interval '1 hour');
  checks := checks + 1;

  execute 'reset role';
  raise exception 'FACILITY_CLASS_BLOCKS_OK: % checks', checks;
end $test$;
