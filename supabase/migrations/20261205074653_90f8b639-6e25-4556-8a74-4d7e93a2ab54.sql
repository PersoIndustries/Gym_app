drop policy if exists "events external delete" on public.community_events;
create policy "events external delete" on public.community_events as restrictive for delete to authenticated
 using ((select public.is_platform_admin((select auth.uid()))) or not (origin='external' and status='published'));