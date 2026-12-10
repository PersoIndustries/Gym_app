create table public.event_proposals (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null default 'competition',
  format text not null default 'individual',
  description text,
  location text not null,
  url text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  organization text,
  contact_name text not null,
  contact_email text not null,
  contact_phone text,
  status text not null default 'pending',
  review_note text,
  event_id uuid references public.community_events(id) on delete set null,
  submitted_by uuid,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index event_proposals_status_idx on public.event_proposals(status, created_at desc);
create index event_proposals_event_idx on public.event_proposals(event_id);

grant select, delete on public.event_proposals to authenticated;
grant all on public.event_proposals to service_role;
alter table public.event_proposals enable row level security;
create policy "proposals platform read" on public.event_proposals for select to authenticated
  using ((select public.is_platform_admin((select auth.uid()))));
create policy "proposals platform delete" on public.event_proposals for delete to authenticated
  using ((select public.is_platform_admin((select auth.uid()))));
create trigger event_proposals_updated before update on public.event_proposals
  for each row execute function public.set_updated_at();

-- Public form: validated here, never a direct table write.
create function public.submit_event_proposal(
  _title text, _kind text, _format text, _starts timestamptz, _ends timestamptz, _location text,
  _url text, _description text, _organization text, _contact_name text, _contact_email text, _contact_phone text
) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare _id uuid; u uuid;
  t text := btrim(coalesce(_title,'')); loc text := btrim(coalesce(_location,''));
  link text := nullif(btrim(coalesce(_url,'')),''); descr text := nullif(btrim(coalesce(_description,'')),'');
  org text := nullif(btrim(coalesce(_organization,'')),''); who text := btrim(coalesce(_contact_name,''));
  mail text := lower(btrim(coalesce(_contact_email,''))); phone text := nullif(btrim(coalesce(_contact_phone,'')),'');
begin
  if length(t) not between 3 and 120 then raise exception 'Escribe un título de 3 a 120 caracteres'; end if;
  if _kind is null or _kind not in ('competition','race','meetup','seminar','social') or _format is null or _format not in ('individual','pairs','teams') then raise exception 'Tipo o formato no válido'; end if;
  if _starts is null or _ends is null or _ends < _starts then raise exception 'Revisa las fechas: el final no puede ser anterior al inicio'; end if;
  if _ends < now() then raise exception 'El evento ya ha terminado'; end if;
  if _starts > now() + interval '3 years' then raise exception 'La fecha queda demasiado lejos'; end if;
  if length(loc) not between 2 and 200 then raise exception 'Indica el lugar del evento'; end if;
  if link is not null and (link !~ '^https://[^[:space:]]+$' or length(link) > 500) then raise exception 'El enlace debe empezar por https://'; end if;
  if length(coalesce(descr,'')) > 5000 then raise exception 'La descripción admite hasta 5000 caracteres'; end if;
  if length(coalesce(org,'')) > 120 then raise exception 'El nombre de la organización admite hasta 120 caracteres'; end if;
  if length(who) not between 2 and 120 then raise exception 'Indica tu nombre'; end if;
  if length(mail) > 255 or mail !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Escribe un correo válido'; end if;
  if phone is not null and phone !~ '^[0-9+() .-]{6,30}$' then raise exception 'Escribe un teléfono válido'; end if;
  insert into public.event_proposals(title,kind,format,description,location,url,starts_at,ends_at,organization,contact_name,contact_email,contact_phone,submitted_by)
    values (t,_kind,_format,descr,loc,link,_starts,_ends,org,who,mail,phone,auth.uid()) returning id into _id;
  for u in select r.user_id from public.platform_roles r where r.role = 'super_admin' loop
    perform public.enqueue_notification(u, null, 'event_proposal', 'Nueva propuesta de evento', left(t,80) || ' · ' || coalesce(org, who), '/platform/events', 'evprop:' || _id);
  end loop;
  return _id;
end $$;
revoke all on function public.submit_event_proposal(text,text,text,timestamptz,timestamptz,text,text,text,text,text,text,text) from public;
grant execute on function public.submit_event_proposal(text,text,text,timestamptz,timestamptz,text,text,text,text,text,text,text) to anon, authenticated, service_role;

create function public.review_event_proposal(_proposal uuid, _approve boolean, _note text default null)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare p public.event_proposals; _event uuid;
begin
  if not public.is_platform_admin(auth.uid()) then raise exception 'Solo Meowscle puede revisar propuestas'; end if;
  select * into p from public.event_proposals where id = _proposal and status = 'pending' for update;
  if not found then raise exception 'La propuesta ya está resuelta'; end if;
  if _approve then
    insert into public.community_events(tenant_id,scope,origin,kind,format,title,description,location,url,starts_at,ends_at,status,created_by)
      values (null,'community','external',p.kind,p.format,p.title,p.description,p.location,p.url,p.starts_at,p.ends_at,'published',auth.uid())
      returning id into _event;
  end if;
  update public.event_proposals set status = case when _approve then 'approved' else 'rejected' end,
    review_note = nullif(btrim(left(coalesce(_note,''),500)),''), event_id = _event, reviewed_by = auth.uid(), reviewed_at = now()
    where id = _proposal;
  return _event;
end $$;
revoke all on function public.review_event_proposal(uuid,boolean,text) from public, anon;
grant execute on function public.review_event_proposal(uuid,boolean,text) to authenticated, service_role;

create function public.platform_event_inbox() returns table(review integer, proposals integer, claims integer)
language sql stable security definer set search_path to 'public' as $$
  select (select count(*)::int from public.community_events where status = 'review'),
         (select count(*)::int from public.event_proposals where status = 'pending'),
         (select count(*)::int from public.event_ownership_claims where status = 'pending')
  where public.is_platform_admin(auth.uid()) $$;
revoke all on function public.platform_event_inbox() from public, anon;
grant execute on function public.platform_event_inbox() to authenticated, service_role;