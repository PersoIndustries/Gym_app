alter table public.tenant_settings
  add column if not exists plan_prices_visible boolean not null default true;
