-- Fix: RLS no basta; authenticated necesita GRANT SELECT para leer class_guests.
grant select on public.class_guests to authenticated;
