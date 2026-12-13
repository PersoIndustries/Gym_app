-- Cierra el autoalta público de gimnasios. El alta operativa sigue en create_tenant (consola, is_platform_admin).
revoke execute on function public.create_gym_with_plan(text, text, text, boolean, text, text, text, text, numeric, integer, integer, boolean, text) from public, anon, authenticated;
revoke execute on function public.create_gym_with_activities(text, text, text, boolean, text, text, text, text, numeric, integer, integer, boolean, text[], text) from public, anon, authenticated;
