alter table public.tenant_settings
  add column if not exists week_starts_on smallint not null default 1;

alter table public.tenant_settings
  drop constraint if exists tenant_settings_week_starts_on_check;

alter table public.tenant_settings
  add constraint tenant_settings_week_starts_on_check check (week_starts_on in (0, 1));
