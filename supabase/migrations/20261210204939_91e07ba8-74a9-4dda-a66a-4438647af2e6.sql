alter table public.gym_events add column open_plan_ids uuid[] not null default '{}';

create or replace function public.validate_gym_event() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if length(btrim(new.title)) < 1 or length(new.title) > 120 then raise exception 'Escribe un título de hasta 120 caracteres'; end if;
  if new.ends_at <= new.starts_at then raise exception 'El final debe ser posterior al inicio'; end if;
  new.open_plan_ids := coalesce((select array_agg(distinct x) from unnest(new.open_plan_ids) x), '{}');
  if exists(select 1 from unnest(new.open_plan_ids) x where not exists(select 1 from public.membership_plans p where p.id = x and p.tenant_id = new.tenant_id)) then raise exception 'Cuota de otro gimnasio'; end if;
  return new;
end; $$;
revoke execute on function public.validate_gym_event() from public, anon, authenticated;
create trigger validate_gym_event before insert or update on public.gym_events for each row execute function public.validate_gym_event();