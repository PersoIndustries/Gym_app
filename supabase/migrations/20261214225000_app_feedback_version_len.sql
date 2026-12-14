-- La etiqueta de versión incluye el build (COMMIT_REF) y puede superar 40 chars.
alter table public.app_feedback drop constraint if exists app_feedback_version_len;
alter table public.app_feedback
  add constraint app_feedback_version_len check (app_version is null or char_length(app_version) <= 80);

create or replace function public.submit_app_feedback(
  _title text,
  _body text,
  _kind text,
  _tenant_id uuid default null,
  _app_version text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  title text := trim(coalesce(_title, ''));
  body text := trim(coalesce(_body, ''));
  kind text := lower(trim(coalesce(_kind, '')));
  ver text := nullif(trim(coalesce(_app_version, '')), '');
  tid uuid := _tenant_id;
  n int;
  fid uuid;
  allowed boolean := false;
begin
  if uid is null then raise exception 'Debes iniciar sesión'; end if;

  perform pg_advisory_xact_lock(hashtextextended('appfb:' || uid::text, 0));

  if public.is_platform_staff(uid) then
    allowed := true;
  elsif exists (
    select 1 from public.tenant_members m
    where m.user_id = uid and m.status = 'active'
  ) then
    allowed := true;
  end if;
  if not allowed then
    raise exception 'Solo miembros del gimnasio pueden enviar ideas';
  end if;

  if tid is not null then
    if not exists (
      select 1 from public.tenant_members m
      where m.tenant_id = tid and m.user_id = uid and m.status = 'active'
    ) then
      raise exception 'No perteneces a ese gimnasio';
    end if;
  end if;

  if kind not in ('idea', 'bug') then raise exception 'Tipo no válido'; end if;
  if char_length(title) < 1 or char_length(title) > 80 then raise exception 'Título no válido'; end if;
  if char_length(body) < 1 or char_length(body) > 2000 then raise exception 'Describe la idea o el fallo'; end if;
  if ver is not null then ver := left(ver, 80); end if;

  select count(*) into n from public.app_feedback
  where user_id = uid and created_at > now() - interval '24 hours';
  if n >= 5 then raise exception 'Has enviado demasiadas ideas hoy. Prueba mañana.'; end if;

  insert into public.app_feedback (user_id, tenant_id, kind, title, body, app_version)
  values (uid, tid, kind, title, body, ver)
  returning id into fid;
  return fid;
end;
$$;
