# Mejoras durante desarrollo
- [x] Eliminar clases con confirmación según inscritos y avisos personalizados de clase; CLASS_NOTICES_OK.
- [x] Aviso de pérdida/recuperación de conexión y pantalla de error en español (`ConnectionBanner` + error boundary).
- [x] Tope mensual de clases por cuota, nota de lesiones/salud y ficha del socio con asistencias; MONTHLY_MEDICAL_OK.
- [x] Separar acceso a instalaciones de permiso de reserva, con días y franjas propios.
- [x] Cuotas: clases opcionales, límite semanal 0, bono de prueba y precio mensual 0.
- [x] Pestaña de códigos en Cuotas (varios códigos, cuota automática, aprobación, usos, caducidad).
- [x] Ayudas (i) discretas en cuotas, calendario, perfil, reservas, clases y consola.
- [x] Ocultar Espacios del menú cuando esté desactivado.
- [x] Alumnos sin cuota: pantalla de espera y lecturas protegidas; CONTENT_ACCESS_OK.
- [x] Alternativas, avatares de coach, calendario compacto, logos de actividad y temas cerrados.
- [x] Exigir cuota para participar; asignación automática por código/aprobación.
- [x] Privacidad con asistente anónimo; peso con RM; profesor gestiona asistentes y horario fijo.
- [x] Reserva de espacios, vacaciones/cierres, cuotas reales y franjas de instalaciones.
- [x] Pruebas de reglas e aislamiento entre boxes.

# Entrada, alta de gimnasio y marca
- [x] Acceso contextual (plan, código, OAuth/retorno) y landing SaaS B2B.
- [x] Temas cerrados por box + logo; acceso tematizado en `/b` y `/auth`.
- [x] Precios SaaS (Starter/Pro/Elite) y asistente de alta autoservicio.
- [x] Foto post-clase (recorte, filtro, logos, descarga) y logo por tipo de clase.
- [x] QR del enlace de invitación (`InviteQr`).
- [ ] Desactivar confirmación de registro en el panel de Supabase (ops externo).
- [ ] Suscripción SaaS real del box (pasarela de pago).
- [ ] Logos en bucket público: bloqueado por política del workspace; hoy van con signed URLs.

# Tareas
- [x] Cancelación SQL (cron), recuperación por email/cambio de contraseña, logos WebP privados.
- [x] Editor post-clase 9:16 y seguridad MEDIA_CANCEL / TENANT_ISOLATION.
- [x] Copiar tareas al portapapeles en `/dev`.

## Códigos, roles y perfil
- [x] Entrega C: permisos granulares de clases, WOD, profesores y asistencia (SQL + pantallas + matriz Profesor).
- [x] Códigos promocionales SaaS; separación Admin/Profesor; perfil por secciones.
- [x] Bloque A: inicio sin cuota, «Mi actividad», etiqueta «Tu clase», foto en canceladas.
- [x] Bloque C: salas duales (reservables + clases), sala habitual por actividad y agenda staff con filtro por profesor.
- [x] Bloque B (parcial): avatar WebP y restaurar foto de Google.
- [ ] Sticker/vídeo en foto finish (pendiente de diseño/producto).

# Avisos al teléfono
- [x] Perfil → Avisos, cola SQL, envío y «Avisar del entreno»; aislamiento NOTIFICATIONS_OK.
- [x] Preferencias, reintentos y destinos restringidos.
- [ ] Probar recepción real en Android e iPhone tras publicar (dispositivo + avisos por hora).

# Eventos por niveles
- [x] Niveles, revisión de plataforma, actividades, preguntas/exportaciones; EVENT_LEVELS / EVENT_ACTIVITIES / ACTIVITY_QUESTIONS.
- [x] Panel del organizador (`/organizer`) con eventos y actividades delegadas.
- [x] Solicitud de autoría externa con justificante y aprobación en consola.
- [x] Propuestas externas: editar antes de publicar y opción sin avisar (v0.9.0); EVENT_PROPOSALS_OK.

# Clases sueltas, salas, foto finish y comunicados
- [x] Clase suelta, sala habitual, foto finish configurable y comunicados; ANNOUNCEMENTS_OK.

# Campanita y avisos al profesor
- [x] Campanita (bandeja, iconos, 7 días), avisos al profesor y «¡Buen trabajo!» al acabar; NOTICE_INBOX / CLASS_DONE.
- [x] Avisos de solicitudes de acceso; JOIN_NOTICES_OK.

# Consola, calendario público y cierres
- [x] Consola móvil, gestión de eventos/propuestas/autorías, calendario público y portada.
- [x] Gestión > Cierres con calendario mensual.
- [x] Usuarios de plataforma, catálogo de actividades/ejercicios y novedades editables.
- [ ] Correo al Super Admin cuando llega una propuesta (dominio/SMTP).

# Métricas
- [x] Consola: actividad, uso y límites, negocio; conexiones activas y avisos en cola/caducados; PLATFORM_METRICS_OK.
- [x] Gestión > Métricas: resumen mensual, actividades, socios, horarios y exportación Excel/PDF; GYM_METRICS_OK.
- [ ] Probar Gestión > Métricas y sus descargas con sesión real en móvil.

# Enlaces compartidos
- [x] Retorno al destino tras login y evento público sin sesión / ficha correcta si ya eres socio.

# QA pendiente (no es feature nueva)
- [ ] Pasada manual con sesión real + móvil: clases/avisos, eventos, campanita, comunicados, cierres, push, exports, enlaces compartidos.
- [ ] Reejecutar `tenant_isolation.sql` completo en un entorno con sesión de prueba administrada.

## Gamificación Meow (diseño)
- [x] Documento de diseño: [docs/GAMIFICATION.md](docs/GAMIFICATION.md).
- [ ] Fase 1+: implementar según el plan (flag, shell IA, ledger, RMs por actividad, etc.).
