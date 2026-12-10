-- Unidad por ejercicio del catálogo del gym.
alter table public.exercises add column if not exists unit text;
update public.exercises set unit = case when uses_load then 'kg' else 'reps' end where unit is null;
alter table public.exercises alter column unit set default 'kg';
alter table public.exercises alter column unit set not null;
alter table public.exercises drop constraint if exists exercises_unit_check;
alter table public.exercises add constraint exercises_unit_check check (unit in ('kg','lb','m','km','cal','reps','time'));

-- Marcas personales ligadas al ejercicio (value; tiempo en segundos).
alter table public.personal_records add column if not exists exercise_id uuid references public.exercises(id) on delete cascade;
alter table public.personal_records add column if not exists value numeric;

update public.personal_records pr
set exercise_id = e.id, value = coalesce(pr.value, pr.weight_kg)
from public.exercises e
join public.tenant_members tm on tm.tenant_id = e.tenant_id
where pr.exercise_id is null
  and tm.user_id = pr.user_id
  and lower(trim(e.name)) = lower(trim(pr.lift));

update public.personal_records pr
set exercise_id = e.id, value = coalesce(pr.value, pr.weight_kg)
from public.exercises e
where pr.exercise_id is null
  and pr.tenant_id is not null
  and e.tenant_id = pr.tenant_id
  and lower(trim(e.name)) = lower(trim(pr.lift));

update public.personal_records set value = weight_kg where value is null and weight_kg is not null;
delete from public.personal_records where exercise_id is null or value is null;

alter table public.personal_records alter column exercise_id set not null;
alter table public.personal_records alter column value set not null;
alter table public.personal_records alter column lift drop not null;

drop index if exists personal_records_user_lift;
create unique index if not exists personal_records_user_exercise on public.personal_records(user_id, exercise_id);
