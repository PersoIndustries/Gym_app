create or replace function public.box_coaches(_tenant uuid) returns table(user_id uuid, full_name text, avatar_url text)
language sql stable set search_path = public as $$
 select m.user_id,
  case when p.show_alias and nullif(trim(p.alias),'') is not null then
    case when public.has_tenant_role(auth.uid(),_tenant,'{coach,admin}') and nullif(trim(p.full_name),'') is not null
      then trim(p.alias)||' ('||trim(p.full_name)||')' else trim(p.alias) end
  else coalesce(nullif(trim(p.full_name),''),'Profesor') end,
  p.avatar_url
 from public.tenant_members m left join public.profiles p on p.id=m.user_id
 where m.tenant_id=_tenant and m.role in ('coach','admin') and public.is_tenant_member(auth.uid(),_tenant) order by 2;
$$;
revoke execute on function public.box_coaches(uuid) from public, anon;
grant execute on function public.box_coaches(uuid) to authenticated;

create or replace function public.set_coach_public_name() returns trigger
language plpgsql security definer set search_path = public as $$
declare shown text;
begin
  if new.coach_id is null then return new; end if;
  select case when p.show_alias and nullif(trim(p.alias),'') is not null then trim(p.alias) else nullif(trim(p.full_name),'') end
    into shown from public.profiles p where p.id = new.coach_id;
  new.coach_name := coalesce(shown, 'Profesor');
  return new;
end $$;
revoke execute on function public.set_coach_public_name() from public, anon, authenticated;

drop trigger if exists zz_coach_public_name on public.classes;
create trigger zz_coach_public_name before insert or update of coach_id, coach_name on public.classes
  for each row execute function public.set_coach_public_name();
drop trigger if exists zz_coach_public_name on public.class_templates;
create trigger zz_coach_public_name before insert or update of coach_id, coach_name on public.class_templates
  for each row execute function public.set_coach_public_name();