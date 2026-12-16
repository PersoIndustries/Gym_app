-- Novedad 0.9.0: editar propuesta y publicar sin aviso.
INSERT INTO public.platform_changelog (version, released_on, title, body, published)
SELECT
  '0.9.0',
  '2026-12-16',
  'Propuestas de evento: editar y publicar sin avisar',
  $b$Al aceptar una propuesta externa puedes corregir título, fechas, lugar y demás antes de publicarla, y elegir «Publicar y avisar» o «Publicar sin avisar». El mismo criterio (notify_on_publish) aplica al aprobar eventos de comunidad en la pestaña Eventos.$b$,
  true
WHERE NOT EXISTS (
  SELECT 1 FROM public.platform_changelog c
  WHERE c.title = 'Propuestas de evento: editar y publicar sin avisar'
);

-- Roadmap interno (/dev): marcar semillas antiguas ya cubiertas.
UPDATE public.roadmap_items
SET status = 'done', updated_at = now()
WHERE status <> 'done'
  AND title IN (
    'Conectar Supabase real y migrar esquema',
    'Implementar RLS multi-tenant',
    'Reservas de instalaciones',
    'Correlación de calendarios',
    'Control de acceso por tipo de cuota',
    'Notificaciones (email + push)',
    'Biblioteca de ejercicios y WODs',
    'Eventos públicos y carreras'
  );
