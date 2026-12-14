-- Feedback de plataforma: ideas y fallos de miembros activos / staff plataforma.

create table public.app_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tenant_id uuid references public.tenants(id) on delete set null,
  kind text not null check (kind in ('idea', 'bug')),
  title text not null,
  body text not null,
  status text not null default 'new' check (status in ('new', 'read', 'archived')),
  app_version text,
  created_at timestamptz not null default now(),
  constraint app_feedback_title_len check (char_length(trim(title)) between 1 and 80),
  constraint app_feedback_body_len check (char_length(trim(body)) between 1 and 2000),
  constraint app_feedback_version_len check (app_version is null or char_length(app_version) <= 80)
);

create index app_feedback_created_idx on public.app_feedback (created_at desc);
create index app_feedback_user_created_idx on public.app_feedback (user_id, created_at desc);

alter table public.app_feedback enable row level security;

create policy "app_feedback admin all" on public.app_feedback
  for all to authenticated
  using (public.is_platform_admin(auth.uid()))
  with check (public.is_platform_admin(auth.uid()));

grant select, update, delete on public.app_feedback to authenticated;
-- INSERT solo vía submit_app_feedback (security definer).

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

revoke all on function public.submit_app_feedback(text, text, text, uuid, text) from public, anon;
grant execute on function public.submit_app_feedback(text, text, text, uuid, text) to authenticated, service_role;

comment on function public.submit_app_feedback(text, text, text, uuid, text) is
  'Authenticated RPC: members (active) or platform staff submit idea/bug feedback; rate-limited; writes via SECURITY DEFINER.';
