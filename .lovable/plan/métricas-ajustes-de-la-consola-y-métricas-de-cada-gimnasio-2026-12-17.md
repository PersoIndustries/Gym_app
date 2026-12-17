# Métricas: ajustes de la consola y métricas de cada gimnasio

## Parte 1 · Terminar lo pendiente de la consola (Uso y límites)

1. **Conexiones a la base de datos**: la tarjeta pasa a mostrar «Trabajando ahora» (las que ejecutan algo en ese instante) como dato principal, y debajo «En reposo: N de 60» como dato informativo. La barra de aviso solo se pinta con el total frente al máximo cuando supera el 80 %, para que el 45 % habitual en reposo no parezca saturación.
2. **Avisos en cola**: hoy la tarjeta cuenta todos los avisos sin enviar (ahora mismo 34, todos «Nuevo evento»). Un aviso solo puede salir al móvil durante sus primeras 6 horas, así que la tarjeta se divide en:
   - «En cola»: los que aún pueden salir (menos de 6 h).
   - «Caducados sin enviar»: los que ya no saldrán, con el total de los últimos 7 días.
   No se borra ningún aviso: siguen visibles en la campanita de cada persona.

## Parte 2 · Gestión > Métricas (para administradores y profesores con permiso)

La pantalla actual solo dice «Próximamente». La sustituyo por una pantalla con selector de mes (mes natural, anterior/siguiente) y cuatro bloques:

```text
[ <  Diciembre 2026  > ]                         [ Exportar v ]

Resumen del mes
  Socios activos en la app | Socios que han venido a clase | Altas | Bajas/suspendidos
  Clases impartidas | Ocupación media | Asistencia | Ausencias | Canceladas
  Gráfica: asistencias por día        Gráfica: socios activos por día

Por actividad                      (CrossFit, Halterofilia, Open Box…)
  Clases · Reservas · Asistencias · Ocupación · Personas distintas
  Al tocar una actividad -> lista de quién ha asistido y cuántas veces

Socios
  Tabla: Nombre · Cuota · Clases asistidas · Ausencias · Última clase · Última vez en la app
  Filtros: actividad, «sin venir este mes», orden por más/menos asistencias

Horarios y profesores
  Horas y días de la semana con más reservas (para decidir horarios)
  Por profesor: clases dadas, asistentes, ocupación media
```

Ideas extra incluidas por su utilidad operativa:
- **Socios en riesgo**: con cuota activa y sin asistir a ninguna clase en el mes (o en los últimos 14 días).
- **Clases con poca gente**: franjas con ocupación media por debajo del 30 %, candidatas a moverse o quitarse.
- **Ausencias repetidas**: socios con 2 o más ausencias sin cancelar en el mes.
- **Uso de la cuota**: socios que han llegado al tope semanal o mensual de su cuota.

### Exportación
Botón «Exportar» con Excel y PDF, igual que la exportación de respuestas de actividades:
- Excel con una hoja por bloque: Resumen, Por actividad, Socios (una fila por socio con una columna por actividad) y Profesores.
- PDF con el resumen del mes y la tabla de socios.
- Los textos se limpian para que no puedan ejecutarse como fórmulas al abrir el Excel.

### Quién lo ve
- Administradores, y profesores que tengan el permiso ya existente «Ver métricas y marcas». La comprobación se hace en la base de datos, no solo en la pantalla.
- Solo datos del propio gimnasio.
- Los socios que ocultan su identidad en asistencia siguen la misma regla que ya aplica la lista de asistentes para el equipo (no se inventa una regla nueva).
- Las notas médicas no aparecen en esta pantalla ni en los archivos exportados.

### Limitación a tener en cuenta
«Socios activos en la app» se registra desde el 16 de diciembre, así que los meses anteriores mostrarán ese dato vacío. Las asistencias a clase sí tienen histórico completo.

## Detalles técnicos

- **Consola**: nueva migración que redefine `platform_metrics` añadiendo `connections_active` (state = 'active'), `notices_pending` limitado a `created_at > now() - interval '6 hours'` y `notices_expired_7d`; tipos en `src/lib/data/metrics.ts`; tarjetas en `src/routes/_authenticated/metrics.tsx`; ampliar `supabase/tests/platform_metrics.sql`.
- **Gimnasio**: nueva función security definer `gym_metrics(_tenant uuid, _month date)` que exige `has_tenant_permission(auth.uid(), _tenant, 'members.view_metrics')` y devuelve JSON con: días (Europe/Madrid), actividades, socios (con recuento por actividad), profesores, horas/días de la semana y totales. Fuentes: `classes`, `class_enrollments` (asistió = `attended = true`; ausencia = `booked` con `attended = false`; sin marcar se cuenta aparte como «sin pasar lista»), `activity_types`, `tenant_members`, `user_memberships`, `user_activity`. Sin tablas nuevas.
- **Lógica pura con pruebas**: `src/lib/access/gym-metrics.ts` (socios en riesgo, clases flojas, ausencias repetidas, filas de exportación, saneado de fórmulas) y su `.test.ts`.
- **Datos**: `gymMetricsQuery` en `src/lib/data/gym.ts` (las pantallas no leen la base directamente).
- **Exportación**: `src/lib/export/gym-metrics.ts` reutilizando `write-excel-file`, `jspdf` y `deliverFile`.
- **Pantalla**: `src/routes/_authenticated/admin/metrics.tsx` con mes en la URL (`validateSearch`), reutilizando `SeriesChart`, `Kpi` y `UsageBar` de `MetricCharts.tsx`.
- **Pruebas SQL**: `supabase/tests/gym_metrics.sql` (profesor sin permiso y socio rechazados, otro gimnasio rechazado, recuentos por actividad y por socio correctos) y ampliación de `tenant_isolation.sql`.
- Actualizar el texto de ayuda de la pantalla en `ScreenHelp.tsx` y `roadmap.md`.

## Orden de entrega
1. Ajustes de la consola (migración pequeña + dos tarjetas).
2. Función `gym_metrics` y sus pruebas.
3. Pantalla de Gestión > Métricas.
4. Exportación Excel y PDF.
Cada paso deja la app utilizable si se interrumpe.
