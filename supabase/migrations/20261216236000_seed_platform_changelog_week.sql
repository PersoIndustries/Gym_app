-- Semilla de novedades (última semana). Idempotente por título.
INSERT INTO public.platform_changelog (version, released_on, title, body, published)
SELECT v.version, v.released_on::date, v.title, v.body, true
FROM (VALUES
  (
    '0.8.1',
    '2026-12-16',
    'Usuarios en la consola de plataforma',
    $b$El Super Admin puede listar todas las cuentas, ver a qué boxes pertenecen, quitar a alguien de un gimnasio o borrar la cuenta (con bloqueos si eres tú mismo o el único admin activo del box). El listado va en tabla compacta en escritorio.$b$
  ),
  (
    '0.7.0',
    '2026-12-16',
    'Consola reorganizada: actividades y novedades editables',
    $b$Menú de plataforma agrupado (Operar / Producto / Negocio / Plataforma). El catálogo de actividades por defecto al crear un box se edita en consola; las notas de versión viven en Novedades (distinto del roadmap interno).$b$
  ),
  (
    '0.6.0',
    '2026-12-16',
    'Catálogo Meowscle de ejercicios y Mi actividad',
    $b$Biblioteca compartida de ejercicios (explicación e imagen) que cada box puede ocultar o ampliar. Mi nivel pasa a Mi actividad y los ejercicios se vinculan a las actividades del gimnasio; filtros por actividad en consola y atletas.$b$
  ),
  (
    '0.5.0',
    '2026-12-16',
    'Espacios duales y admin del box más claro',
    $b$Las salas pueden ser reservables y a la vez albergar clases, sin dobles reservas. La gestión del box se unifica en menos pantallas; avisos de cancelación automática más ágiles y métricas de actividad.$b$
  ),
  (
    '0.4.2',
    '2026-12-15',
    'Enlaces compartidos que vuelven al destino',
    $b$Tras entrar (correo o Google) abres la página que te habían compartido. Los eventos públicos se pueden ver sin sesión; el evento del propio gym abre la ficha correcta si ya eres socio.$b$
  ),
  (
    '0.3.5',
    '2026-12-14',
    'Invitados en clase, feedback y perfil de salud',
    $b$Puedes apuntar invitados sin cuenta (nombre + nota) contando aforo y mínimo. Canal de ideas y fallos bajo la versión (Super Admin). Lesiones y salud en pestaña propia del perfil, siempre visibles para quien corresponde. Inicio del staff con Hoy y clases a las que asistes.$b$
  ),
  (
    '0.3.2',
    '2026-12-14',
    'Clases y eventos más claros en el día a día',
    $b$Tarjetas de clase con logo de actividad más grande, plazas compactas y clic en toda la tarjeta. Preferencia de cancelación por mínimo editable en clases ya creadas. Publicar eventos con o sin aviso a socios; cambiar participación desde Mi actividad.$b$
  ),
  (
    '0.3.0',
    '2026-12-13',
    'Borrar gimnasios, logos de actividad y semana a medida',
    $b$Alta pública de boxes cerrada; desde consola se pueden eliminar gimnasios. Logo de actividad en horario fijo e inicio. Preferencia de inicio de semana (lunes/domingo). Eliminar clases con avisos a asistentes; quien revisa solicitudes ve el nombre de quien pide entrar.$b$
  ),
  (
    '0.2.22',
    '2026-12-11',
    'Comunicados con caducidad y permisos de profesor',
    $b$Los comunicados se pueden limitar hasta una fecha, ocultar o volver a mostrar, y también aparecen en el inicio del equipo. Permisos granulares del box (socios, config, espacios) y matriz editable del rol Profesor por secciones.$b$
  ),
  (
    '0.2.20',
    '2026-12-10',
    'Campanita, clases sueltas y consola en móvil',
    $b$Campanita de avisos (7 días, iconos y colores) con notificaciones al profesor y a socios. Clases sueltas, foto finish configurable y comunicados del gym. Consola usable en móvil, moderación de eventos por Super Admin y tope mensual de clases en cuotas con ficha de socio más completa.$b$
  )
) AS v(version, released_on, title, body)
WHERE NOT EXISTS (
  SELECT 1 FROM public.platform_changelog c WHERE c.title = v.title
);
