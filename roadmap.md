# Mejoras durante desarrollo
- [x] Eliminar clases con confirmación según inscritos y avisos personalizados de clase; CLASS_NOTICES_OK (14 comprobaciones de permisos, destinatarios y borrado en cascada), 256 pruebas y compilación correcta.
- [ ] Probar «Eliminar clase» y «Avisar a los asistentes» con sesión y recepción en móviles; bloqueado por sesión de Supabase externo no disponible para pruebas automáticas.
- [ ] Aviso de pérdida y recuperación de conexión y pantalla de error en español; comprobar transiciones y reintento.
- [x] Tope mensual de clases por cuota (mes natural), nota de lesiones y salud en el perfil y ficha del socio con asistencias; MONTHLY_MEDICAL_OK (16) y 232 pruebas pasan. Pantallas con sesión pendientes de prueba manual.
- [x] Separar acceso a instalaciones de permiso de reserva, con días y franjas propios; validación SQL también para staff participante.
- [x] Cuotas: clases opcionales, límite semanal 0, bono de prueba total por periodo de cuota y precio mensual 0; 118 pruebas y 16 comprobaciones SQL reales pasan, sin datos temporales.
- [x] Pestaña de códigos en Cuotas: varios códigos, cuota automática opcional, aprobación, usos y caducidad; permisos y aislamiento comprobados.
- [x] Ayudas (i) discretas en cuotas, calendario, perfil, reservas, clases y consola; explicaciones al pulsar, no permanentes. Pantallas con sesión pendientes por Supabase externo.
- [x] Ocultar Espacios del menú y accesos de Gestión cuando esté desactivado, también para admins/profesores; regla probada.
- [x] Alumnos sin cuota: pantalla de espera y lecturas protegidas; staff conserva gestión. CONTENT_ACCESS_OK: 8 comprobaciones reales sin fixtures persistidos.
- [x] Ocultar fases vacías, avatar del profesor con ficha y biografía editable para todos; logos a la derecha de la hora y tarjetas rediseñadas.
- [x] Calendario compacto, filas mensuales necesarias y filtros debajo. Pruebas de reglas pasan; visualización autenticada pendiente por Supabase externo.
- [x] Exigir cuota para participar; asignación automática por código y tras aprobación: QUOTAS_INVITES_OK (13) y CLASS_SPACES_OK (11), sin conservar fixtures.
- [x] Calendario de selección de día sin tarjetas dentro; fondo de día cerrado y asistencia neutra sin seleccionar (verificación visual con sesión externa pendiente).
- [x] Logos predeterminados de actividades/eventos y selección de tipos al crear gimnasio, respetando límites; 100 pruebas pasan.
- [x] Actualizar socios por plan (100/500/ilimitado) y tipos de clase (5/15/ilimitado), con límites SQL y pruebas autenticadas sin conservar fixtures.
- [x] Ampliar temas cerrados con fondos claros y aurora, vista previa compartida en alta y gestión; 80 pruebas y visualización móvil/escritorio verificadas.
- [x] Privacidad con asistente anónimo y avatar de interrogación.
- [x] Peso pulsable con RM, porcentaje y edición del RM.
- [x] Profesor añade asistentes y cambia nombre/vista de la clase.
- [x] Alternativas como fases/ejercicios añadidos; edición y borrado con lápiz.
- [x] Gestión de profesores desde socios.
- [x] Reserva de espacios: disponibilidad, aprobación, cancelación y gestión.
- [x] Pruebas de privacidad, permisos y reservas: 40 pruebas, 74 checks de aislamiento y 11 de clases/reservas.
- [x] Inicio temporal con accesos a boxes y creación de gimnasio.
- [x] Foto del coach, estados temporales y colores de asistencia; ocultar «No voy» en Mis clases.
- [x] Calendario mensual y semanal más informativo para usuarios y staff.
- [x] Ejercicios personalizados, fases nuevas y alternativas; series/repeticiones claras.
- [x] Coach desde listado y estado explícito del horario fijo.
- [x] Cuotas reales configurables, asignación a alumnos y franjas de acceso a instalaciones.
- [x] Vacaciones y cierres visibles del gimnasio.
- [x] Pruebas de reglas (38) y aislamiento entre boxes (58); inicio verificado en móvil/escritorio.
- [ ] Verificar los flujos con sesión: Supabase externo no permite obtener una sesión de prueba.
# Entrada, alta de gimnasio y marca
- [x] Acceso contextual: alta con plan conservado, código en URL, bienvenida genérica, roles reales y retorno de confirmación/OAuth; 93 pruebas pasan y entradas verificadas en navegador móvil/escritorio (registro real y retorno por email pendientes de sesión externa).
- [ ] Desactivar confirmación de registro en Supabase externo: requiere ajustar «Confirm email» en su panel.
- [x] Temas cerrados por box (lima actual, amarillo, rojo, azul) + logo.
- [x] Acceso del socio tematizado en /b/código y /auth.
- [x] Landing SaaS B2B en la raíz (para dueños de box).
- [x] Precios y planes SaaS (Starter/Pro/Elite, prueba 14 días).
- [x] Asistente de alta de gimnasio autoservicio (cuenta → box → plan → marca).
- [ ] Suscripción SaaS real del box (pasarela de pago).
- [ ] QR del enlace (el checklist inicial y la subida de logo están implementados).
- [x] Foto post-clase con el WOD superpuesto: recorte vertical, filtro, logos del gym y de la clase, descarga para redes.
- [x] Logo por tipo de clase (admin) visible en clase, listado y calendario; simplificar el calendario.
# Tareas
- [x] Cancelación SQL cada 15 minutos: cron activo, ejecución real verificada.
- [x] Recuperación por email y cambio de contraseña con contraseña actual (74 pruebas pasan; entrega del email sin verificar).
- [x] Logos WebP optimizados a 512 px, almacenamiento privado, marca y tipos de clase.
- [x] Editor post-clase: recorte 9:16, filtros, WOD personalizado, marcas y descarga PNG 1080×1920 verificados.
- [x] Seguridad de logos y cancelación: MEDIA_CANCEL_OK y TENANT_ISOLATION_OK (110 comprobaciones), sin conservar datos de prueba.
- [ ] Logos subidos en acceso público: bloqueado por la política del workspace; permitir buckets públicos y cambiar gym-logos a público.
- [ ] Validar recepción de email de recuperación y flujos autenticados: Supabase externo no permite sesión de prueba administrada.
- [x] Copiar tareas al portapapeles (todas, filtradas, seleccionadas) y repaso de hechas.

## Códigos, roles y perfil
- [ ] Entrega C: aplicar permisos detallados de clases, WOD, profesores y asistencia en SQL y pantallas, conservando permisos antiguos.
- [ ] Verificar Entrega C con pruebas de permisos y aislamiento; navegador con sesión sujeto a acceso Supabase externo.
- [x] Códigos promocionales con descuento, usos y afiliados (Super Admin)
- [x] Separación Admin / Profesor y solicitudes de eventos
- [x] Perfil por secciones y "Mis datos" del profesor
- [x] Bloque A: inicio sin cuota con últimas clases y tablón de eventos, etiqueta «Tu clase» superpuesta, foto en canceladas tras la hora, «Mi actividad» con eventos e historial.
- [ ] Bloque C: salas internas ligadas a actividades/clases y calendario de salas para staff con filtro por profesor.
- [ ] Bloque B: avatar WebP subido + restaurar Google; sticker para vídeo en foto finish.
# Avisos al teléfono
- [x] Perfil → Avisos, cola en SQL, envío y botón «Avisar del entreno» (sin probar en un teléfono real).
- [ ] Probar en Android e iPhone instalado; los avisos por hora solo arrancan tras publicar la app en Lovable.
- [x] Ampliar aislamiento de avisos en `tenant_isolation.sql`; prueba específica real `notifications.sql`: NOTIFICATIONS_OK, 12 comprobaciones sin conservar datos.
- [x] Envío: respetar preferencias actuales, conservar fallos temporales, restringir destinos y aislar el envío inmediato por usuario/gimnasio; 10 pruebas pasan.
- [ ] Ejecutar un aviso real tras publicar y comprobar recepción en Android e iOS; requiere publicación y teléfono con avisos activados.
# Eventos por niveles
- [x] Exportaciones de preguntas: 25 pruebas pasan (incluida generación real de PDF/Excel y texto para copiar); ACTIVITY_QUESTIONS_OK: 12 comprobaciones reales de respuestas y permisos, sin conservar datos; títulos largos del PDF sin solapamiento y errores de consulta visibles.
- [ ] Comprobar copiar y descargar desde la ficha de actividad en ordenador y móvil con sesión real: Supabase externo no permite generar una sesión de prueba.
- [x] Pregunta opcional y respuesta en la ficha de actividad, con responsables múltiples visibles; ACTIVITY_QUESTIONS_OK (10 comprobaciones reales) y 20 pruebas de eventos; compilación correcta. Revisión visual con sesión bloqueada por Supabase externo.
- [x] Niveles (oficial, externo, gimnasio general, privado), revisión de plataforma antes de publicar a la comunidad, contador global sin nombres y nota oculta: EVENT_LEVELS_OK (17 comprobaciones reales), 177 pruebas pasan.
- [ ] Comprobar las pantallas de eventos con sesión: Supabase externo no permite sesión de prueba.
- [x] Actividades dentro de un evento (oficiales y de cada gimnasio) con «Asistiré» y «Busco pareja» solo interna: EVENT_ACTIVITIES_OK (27 comprobaciones reales) y 24 de aislamiento entre gimnasios, sin conservar datos.
- [ ] Abrir las actividades en pantalla con sesión y reejecutar `tenant_isolation.sql` completo (solo se ejecutó su bloque nuevo): Supabase externo no permite sesión de prueba.
- [ ] Panel del organizador con sus eventos y actividades delegadas, sin ampliar permisos del gimnasio.
- [ ] Solicitud de autoría externa con justificante, aprobación de plataforma y pruebas de aislamiento.
# Clases sueltas, salas, foto finish y comunicados
- [x] Clase suelta desde Gestión > Clases, sala habitual por actividad reparada, foto finish sin entreno y con interruptor en Ajustes, y Notificaciones con comunicados: ANNOUNCEMENTS_OK (18) y 128 pruebas pasan.
- [ ] Verificar en pantalla con sesión y la recepción real del comunicado en móviles: Supabase externo no permite obtener una sesión de prueba.
# Campanita y avisos al profesor
- [x] Campanita con bandeja de avisos (30 días, sin leer, marcar leído), avisos guardados sin notificaciones del móvil, avisos al profesor (cancelación, riesgo, recordatorio, baja de última hora) y eventos de comunidad a todos los socios: NOTICE_INBOX_OK (21 comprobaciones reales, sin conservar datos) y 17 pruebas de reglas.
- [ ] Ver la campanita en pantalla con sesión y en móviles reales: Supabase externo no permite obtener una sesión de prueba.
- [x] `announcements.sql` reejecutada tras la campanita: ANNOUNCEMENTS_OK (18). En la vista previa con sesión del usuario la campanita cargó sus avisos sin errores.
- [ ] Reejecutar `tenant_isolation.sql` completo tras la campanita, y pulsar la campanita con sesión: la sesión del usuario no se comparte con el navegador de pruebas.
# Campanita 7 días, códigos, inicio y consola
- [x] Campanita de 7 días con iconos y colores, aviso «¡Buen trabajo!» al acabar la clase (CLASS_DONE_OK: 9 comprobaciones reales, sin conservar datos), borrado de códigos con aviso del último disponible, estados Caducado/Agotado, flecha en «Últimas clases» y acceso a la consola desde el gimnasio para plataforma.
- [ ] Ver estos cambios en pantalla con sesión: Supabase externo no permite sesión de prueba. El «¡Buen trabajo!» solo se lanza con los avisos por hora, tras publicar.

## Consola, eventos de plataforma y calendario público
- [x] Consola de plataforma en móvil: menú desplegable, filtros a ancho completo y tarjetas en vez de tablas anchas.
- [x] Gestión de eventos del Super Admin en /platform/events: buscar, filtrar, aprobar, ocultar, destacar, editar y eliminar; EVENT_PROPOSALS_OK (20).
- [x] Propuestas de organizadores sin cuenta (/eventos/proponer) con bandeja de revisión; envío real probado en navegador.
- [x] Calendario público con vista de mes, buscador y filtros, y bloque de próximos eventos en la portada; probado en móvil y escritorio.
- [ ] Revisar la consola con sesión en un móvil real: Supabase externo no permite sesión de prueba.
- [ ] Correo al Super Admin cuando llega una propuesta: requiere configurar un dominio de email.

## Cierres con calendario
- [x] Limpieza de datos: todas las clases borradas; AMERICANADA es el único evento.
- [x] Gestión > Cierres con calendario mensual, «Crear cierre» en ventana, lista con eliminar y cuotas que pueden entrar (solo informativo).
- [ ] Ver la pantalla de cierres con sesión: Supabase externo no permite sesión de prueba.

## Avisos de solicitudes de acceso
- [x] Aviso único sin nombres a quien acepta socios, envío inmediato al móvil al solicitar y campanita al día al aceptar; interruptores de Perfil > Avisos reparados. JOIN_NOTICES_OK (18 comprobaciones reales, sin conservar datos).
- [ ] Comprobar la llegada al móvil de un administrador con una solicitud real: requiere teléfono con avisos activados.

## Enlaces compartidos
- [x] Los enlaces a páginas con sesión vuelven a su destino tras entrar (correo, Google y confirmación), y el evento compartido abre la ficha del gimnasio a quien ya es socio.
- [ ] Probar un enlace de evento compartido en un móvil con la app instalada y con cuenta de Google: la sesión real no está disponible en el navegador de pruebas.
