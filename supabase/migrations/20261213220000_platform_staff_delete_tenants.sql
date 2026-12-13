-- Consola: cualquier rol de plataforma puede borrar un gimnasio (antes solo super_admin).
drop policy if exists "tenants platform delete" on public.tenants;
create policy "tenants platform delete" on public.tenants
  for delete to authenticated
  using (public.is_platform_staff(auth.uid()));
