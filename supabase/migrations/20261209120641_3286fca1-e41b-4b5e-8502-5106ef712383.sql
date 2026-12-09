-- Respuestas a la pregunta de una actividad para exportar: solo quien puede editarla
-- (admin u organizador con derechos, o responsable asignado). Los nombres no salen del gimnasio
-- y el perfil anónimo sigue apareciendo como «Anónimo».
create function public.activity_answers(_activity uuid)
returns table(full_name text, gym text, answer text)
language sql stable security definer set search_path to 'public' as $$
 select case
   when ap.user_id=auth.uid() then coalesce(p.full_name,'Atleta')
   when p.hide_attendance then 'Anónimo'
   when public.is_tenant_member(auth.uid(), ap.tenant_id) then coalesce(p.full_name,'Atleta')
   else 'Atleta de otro gimnasio' end,
  t.name, ap.answer
 from public.event_activity_participants ap
 join public.event_activities a on a.id=ap.activity_id
 join public.tenants t on t.id=ap.tenant_id
 left join public.profiles p on p.id=ap.user_id
 where ap.activity_id=_activity and ap.intent='going' and a.question is not null
  and auth.uid() is not null and public.can_edit_event_activity(a.id)
 order by t.name, ap.created_at $$;

revoke execute on function public.activity_answers(uuid) from public, anon;
grant execute on function public.activity_answers(uuid) to authenticated, service_role;