# Meow Economía — Diseño y plan de desarrollo

Documento de diseño para la gamificación de Meowscle. No es implementación: describe el modelo, la IA de pantallas, los contratos de datos a pedir a Lovable y el orden de fases. Todo es **aditivo** respecto al producto actual; reserva, asistencia, cuotas y RLS de clases no cambian de autoridad.

Relacionado: [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## 1. Visión y no-objetivos

### Visión
Potenciar la **asistencia a clases del box** y la **participación en eventos de comunidad** con un bucle simple: asistir → ganar MeowPoints → subir de nivel → desbloquear cosméticos y logros → mostrarlos en perfil, lista de asistencia y foto finish.

Temática **gato / Meowscle**: copy, assets, tiers y el minijuego opcional (Meow Clicker) alineados con la marca. Los temas de box (`theme_preset`) no se reescriben.

### Alcance de cuenta (decisión 1A)
- **Progreso de cuenta Meowscle** (`user_id`): saldo de MeowPoints, nivel, inventario de plataforma, logros de plataforma, equipado.
- **Capa de box** (`tenant_id`): logros y premios definidos por el gimnasio (p. ej. «N clases de tipo X»); pueden otorgar MeowPoints de cuenta y/o items (de plataforma o de catálogo del box).

### No-objetivos (v1)
- Tienda, IAP, canjes por dinero o catálogo pagado.
- Segunda moneda (no hay «XP» aparte de MeowPoints).
- Craft, trading entre usuarios, leaderboards globales competitivos.
- Cambiar reglas de booking, waitlist, cuotas o autorización SQL existentes.
- Perfil público visible fuera del tenant (v1 = solo miembros del mismo gimnasio).

---

## 2. IA de pantallas

### Barra inferior (`AppShell`)
| Slot actual | Destino |
|-------------|---------|
| Inicio | Sin cambio de rol; refuerza próximas clases/eventos (agenda). |
| Calendario | Sin cambio. |
| **Mi actividad** | Pasa a llamarse **Progreso** (`/progress`; `/my-classes` redirige o enlaza historial que sumó puntos). |
| Espacios / Gestión | Condicionales como hoy. |
| **Perfil** | Visión **pública** propia: nivel, badges equipados, RMs según privacidad, historial social. |

No se añade pestaña «Cuenta» en la barra: satura el nav móvil.

### Menú ⋯ (cabecera, junto a la campana)
| Entrada | Ruta / contenido |
|---------|------------------|
| Cuenta | `/account` — ficha editable, salud, privacidad de asistencia/alias, cuota, contraseña, email, switchers de contexto (lo que hoy vive en gran parte de `/profile`). |
| Inventario | `/inventory` — desbloqueados y equipado por slot. |
| Notificaciones | Preferencias actuales (`NotificationSettings`). |
| Cerrar sesión | Igual que hoy. |

### Progreso (`/progress`)
Enfoque en progresión, no en agenda:
1. Hero: nivel + barra de MeowPoints hacia el siguiente nivel + saldo.
2. Secciones: Logros · RMs (por tipo de actividad) · Entrenos/eventos que sumaron puntos · Meow Clicker (si flag).
3. Enlace corto a próximas/historial operativo (Inicio/Calendario o lista legacy).

### Perfil (`/profile`)
- Preview de «cómo te ven los demás» en el box.
- Controles de visibilidad (perfil público sí/no; RMs por actividad; badges; nivel).
- No mezcla ajustes de cuenta (van a `/account`).

### Diagrama

```mermaid
flowchart TB
  subgraph nav [Barra inferior]
    Inicio --> Calendario
    Calendario --> Progreso
    Progreso --> Perfil
  end
  subgraph overflow [Menu tres puntos]
    Cuenta
    Inventario
    Notificaciones
    CerrarSesion
  end
  subgraph economy [Cuenta Meowscle]
    AttendClass[Asistencia clase] --> MeowPoints
    AttendEvent[Evento comunidad] --> MeowPoints
    MeowPoints --> Level
    Achievements --> Inventory
    Inventory --> Equipped
  end
  Progreso --> economy
  Progreso --> RMs[RMs por activity_type]
  Perfil --> Equipped
  Inventario --> Equipped
  GymRules[Logros del box] --> Achievements
```

### Archivos ancla de UI
- `src/components/layout/AppShell.tsx` — nav + ⋯
- `src/routes/_authenticated/my-classes.tsx` → Progreso
- `src/routes/_authenticated/profile.tsx` → split público / cuenta
- `src/components/SocialPhoto.tsx` — slots de foto
- `src/lib/data/box.ts` — `personal_records` / `saveRm`

---

## 3. Economía: MeowPoints = progreso

### Una sola métrica
**MeowPoints** es a la vez el «XP» y el saldo visible. No hay moneda dual ni gasto en tienda.

- Ledger **append-only** de grants (nunca filas de «compra»).
- `level` y progreso de barra se **derivan** del total acumulado vía curva de plataforma (tabla o función pura espejada en TS para tests).
- En UI: etiqueta «MeowPoints»; barra «Nivel N → N+1».

### Fuentes primarias de grants
| Hecho | Nota |
|-------|------|
| Asistencia / enrollment válido a clase | Reaccionar a hechos ya autorizados por SQL (`book_class`, estados de enrollment); no inventar un segundo camino de «voy». Idempotencia por `(user_id, class_id, reason)`. |
| Participación en evento de comunidad | Mismo patrón; intent `going` u equivalente ya validado. |
| Logros (plataforma o box) | Bonus de MeowPoints y/o item. |
| Meow Clicker | Techos diarios bajos; no compite con asistencia real. |

### Curva de nivel (contrato)
- Función pura `levelFromMeowPoints(total) → { level, intoLevel, toNext }`.
- Parámetros de curva en catálogo de plataforma (editable solo por staff de plataforma).
- Tests en `src/lib/meow/` (o `src/lib/access/`) sin Supabase.

### Principio de seguridad
La UI **nunca** escribe el saldo a mano. Solo RPCs/security definer que comprueban el hecho fuente y registran el grant una vez.

---

## 4. Inventario, slots, tiers y equipado

### Modelo
- Catálogo de **items** (plataforma; opcionalmente items de box con `tenant_id`).
- Cada item: `slot`, `tier`, metadatos visuales (`asset_key`, CSS/effect id), reglas de unlock (`min_level`, `achievement_id`, premio de box).
- **Inventario**: filas `user_id` + `item_id` (desbloqueado).
- **Equipado**: como máximo **un item activo por slot** por usuario.

No hay coste en MeowPoints para equipar: desbloqueo ≠ compra.

### Tiers (propuesta de naming gato)
| tier | Uso |
|------|-----|
| `kitten` | Común / primer unlock |
| `alley` | Poco frecuente |
| `purebred` | Raro |
| `legend` | Épico / hitos grandes |

(Equivalente mental: common / rare / epic / legendary.)

### Slots v1
| slot | Superficie |
|------|------------|
| `attendance_effect` | Efecto/visual en la fila del asistente (estilo Discord). |
| `avatar_frame` | Marco alrededor del avatar en listas y perfil. |
| `profile_badge` | Badge junto al nombre / perfil público. |
| `photo_sticker` | Sticker en foto finish (`SocialPhoto`). |
| `photo_filter` | Filtro desbloqueable además de los filtros base actuales. |

Las superficies solo **leen** el equipado; no cambian auth ni capacidad.

---

## 5. Logros: plataforma vs box

### Plataforma
- Catálogo global (`meow_achievements`, `tenant_id` null).
- Criterios tipados: racha de clases, N eventos, primer foto finish, nivel alcanzado, hitos de clicker, etc.
- Evaluación en SQL (triggers/jobs) o RPC al cerrar el hecho; espejo TS solo para progreso mostrado.

### Box (admin)
- Definiciones con `tenant_id`: p. ej. «Asistir a N clases del `activity_type_id` X».
- Solo admin del box crea/edita; coach no (alineado con config admin-only).
- Progreso contado con enrollments reales del tenant (no trust del cliente).
- Recompensa: MeowPoints (cuenta) y/o item (plataforma o item de box).
- Extender `supabase/tests/tenant_isolation.sql` y, si aplica, límites de plan SaaS más adelante.

### Recompensas
Solo: **MeowPoints** y/o **item de inventario**. Nunca una segunda moneda.

---

## 6. RMs por tipo de actividad

### Problema actual
`personal_records` es único por `(user_id, exercise_id)`. Un Back Squat no distingue CrossFit vs otra disciplina del mismo box.

### Modelo objetivo
Clave natural: **`(user_id, exercise_id, activity_type_id)`**.

- En **Progreso**: lista/filtros agrupados por actividad del tenant.
- En **clase / WOD**: el %RM usa el RM del `activity_type_id` de esa clase.
- En **perfil público**: privacidad puede ser global o por actividad (ver §7).

### Migración (pedir a Lovable)
1. Añadir `activity_type_id` (FK a tipos de actividad del tenant; NOT NULL al final).
2. Backfill: para cada RM existente, asignar una actividad por defecto del tenant (p. ej. primera actividad del box, o la más usada en WOD con ese `exercise_id` si se puede inferir). Documentar la regla elegida en la migración.
3. Sustituir unique `(user_id, exercise_id)` por `(user_id, exercise_id, activity_type_id)`.
4. Periodo de transición: UI que obliga a elegir actividad al editar marcas ambiguas.
5. Adaptar `myRmsQuery`, `saveRm`, lecturas de %RM en `class.$classId`, y la sección de marcas que hoy está en perfil → Progreso.

Este cambio es **aditivo en producto** pero **breaking en clave**: se planifica en fase propia, con tests de reglas de carga.

---

## 7. Perfil público y privacidad

### Relación con lo existente
Conservar `hide_attendance` y `show_alias` (asistencia en clase). Añadir:

| Campo / preferencia | Efecto |
|---------------------|--------|
| `profile_public` | Si false, solo el dueño (y staff del box según política) ve la ficha enriquecida. |
| Visibilidad de nivel / badges | Toggles. |
| Visibilidad de RMs | Global o por `activity_type_id`. |

### Audiencia v1
Miembros del **mismo tenant**. No exponer marcas ni inventario a otros boxes ni a anónimos.

### Lectura
RPC o vista segura (`public_profile(user_id, viewer)`) que aplica RLS + preferencias; la UI no inventa campos «secretos».

---

## 8. Superficies cosméticas

### Lista de asistencia
En `class_attendees` / UI de clase: si el perfil no está oculto, mostrar frame/efecto/badge del equipado. Respetar anónimo (`hide_attendance`).

### Foto finish
Extender `SocialPhoto` / `src/lib/media/social.ts`:
- Stickers desbloqueados en el slot `photo_sticker`.
- Filtros extra en `photo_filter` (los filtros base actuales siguen disponibles para todos).
- La foto **sigue sin subirse** al servidor (regla actual).

---

## 9. Meow Clicker

Minijuego opcional en Progreso: animación del gato haciendo un ejercicio; taps otorgan MeowPoints con **techo diario** y logros propios.

- No sustituye grants de clase/evento.
- Antiabuso: rate limit + techo en RPC; el cliente solo anima.
- Detrás del mismo feature flag de gamificación.

---

## 10. Feature flag y publicación gradual

1. Flag de plataforma `gamification_enabled` (o equivalente) + bypass para `platform_roles` (`developer` / `super_admin`).
2. Soft launch: staff plataforma → opt-in por box (`tenant_settings`) → todos.
3. Con flag off: nav e IA nuevas pueden prepararse detrás de flag; sin grants ni tablas expuestas al atleta medio.
4. Schema/migraciones: **solo vía Lovable** (ver `AGENTS.md`); este doc es el contrato.

---

## 11. Plan de desarrollo por fases

| Fase | Qué | Criterio de hecho |
|------|-----|-------------------|
| **0** | Este documento + enlaces en arquitectura/roadmap | Doc revisable y enlazado. |
| **1** | IA shell: rename Progreso, menú ⋯, split `/profile` vs `/account`, redirects | Nav usable; contenido actual accesible; flag puede ocultar stubs. |
| **2** | Ledger MeowPoints + nivel + grants clase/evento | Tests de curva; grants idempotentes; booking intacto. |
| **3** | RMs por `activity_type_id` | Migración Lovable; UI Progreso; %RM correcto en clase. |
| **4** | Logros plataforma + inventario/equipado (sin visuals ricos) | Unlock + equip; isolation si hay datos tenant. |
| **5** | Cosméticos en asistencia + foto finish | Efectos/stickers/filtros respetan privacidad. |
| **6** | Logros de box (admin UI + contadores por actividad) | Admin crea logro; atleta progresa solo en su tenant. |
| **7** | Perfil público + privacidad granular de RMs | RPC/vista segura; mismo tenant. |
| **8** | Meow Clicker + soft launch amplio | Techos; flag off → on por cohortes. |

Capas de código previstas: `src/lib/data/meow.ts` (I/O), `src/lib/meow/*` (reglas puras + tests). No tocar SQL de booking salvo hooks de grant post-hecho ya autorizado.

---

## 12. Contratos de datos / RPCs para Lovable

Checklist para pedir schema. Nombres orientativos; Lovable puede ajustar convenciones del proyecto.

### Tablas / entidades (cuenta)
- [ ] `meow_progress` — `user_id` PK, `meow_points` (total), `updated_at` (o solo ledger + vista).
- [ ] `meow_point_ledger` — `id`, `user_id`, `amount` (>0), `reason`, `source_id` (class/event/achievement/clicker), `created_at`; unique `(user_id, reason, source_id)`.
- [ ] `meow_level_curve` — parámetros de plataforma (o filas umbral por nivel).
- [ ] `meow_items` — catálogo; `slot`, `tier`, `asset_key`, `min_level`, `tenant_id` null|box.
- [ ] `meow_inventory` — `user_id`, `item_id`, `unlocked_at`.
- [ ] `meow_equipped` — `user_id`, `slot`, `item_id` (unique user+slot).
- [ ] `meow_achievements` — catálogo plataforma/box; criterio JSON o columnas tipadas; `tenant_id` null|box.
- [ ] `meow_achievement_progress` / `meow_achievement_unlocks` — progreso y unlock por usuario (+ tenant si aplica).
- [ ] Preferencias de perfil público en `profiles` o tabla satélite (`profile_public`, flags de visibilidad RM).

### RMs
- [ ] `personal_records.activity_type_id` NOT NULL tras backfill.
- [ ] Unique `(user_id, exercise_id, activity_type_id)`.
- [ ] Política de backfill documentada en la migración.
- [ ] RLS sin fuga cross-tenant (como hoy).

### Box
- [ ] CRUD admin de logros de box (RLS `has_tenant_role(..., admin)`).
- [ ] Contadores basados en enrollments/`activity_type_id` del tenant.
- [ ] Extender `tenant_isolation.sql` (y tests dedicados si el bloque crece).

### Flags
- [ ] `gamification_enabled` (plataforma) y/o `tenant_settings.gamification_enabled`.

### RPCs (security definer)
- [ ] `grant_meow_points_for_class(class_id)` — tras hecho de asistencia válido; idempotente.
- [ ] `grant_meow_points_for_event(event_id)` — análogo.
- [ ] `equip_meow_item(item_id)` / `unequip_meow_slot(slot)` — solo si está en inventario.
- [ ] `meow_clicker_tap` o `grant_meow_clicker` — techo diario.
- [ ] `evaluate_meow_achievements(user_id)` o evaluación al vuelo en los grants.
- [ ] `public_box_profile(target_user_id)` — respeta privacidad + mismo tenant.
- [ ] `save_rm` / upsert de marcas con `activity_type_id` (o adaptar API existente).

### Lecturas app (`src/lib/data/meow.ts`)
- [ ] Progreso (puntos, nivel, barra).
- [ ] Inventario + equipado.
- [ ] Logros (plataforma + del tenant activo).
- [ ] RMs indexados por ejercicio × actividad.

### Slots a seedear en catálogo inicial
- [ ] `attendance_effect`, `avatar_frame`, `profile_badge`, `photo_sticker`, `photo_filter` — al menos un item `kitten` desbloqueable por nivel bajo o primer logro de asistencia.

---

## 13. Riesgos

| Riesgo | Mitigación |
|--------|------------|
| Abuso de MeowPoints (cliente inventa grants) | Solo RPC; unique por fuente; clicker con techo. |
| Fuga cross-tenant en logros/items de box | RLS + tests de aislamiento. |
| Migración RM rompe %RM en clases | Fase dedicada; backfill + UI que exige actividad; tests de `weights`. |
| Saturación de nav | Progreso sustituye Mi actividad; Cuenta en ⋯, no en tab. |
| Confusión XP vs MeowPoints | Un solo nombre en producto: MeowPoints. |
| Soft launch a medias | Flag off = sin grants ni superficies cosméticas. |

---

## Resumen ejecutivo

- **MeowPoints** = único progreso (nivel + barra); **sin tienda**.
- Inventario por **desbloqueo** y **equipado** por slot/tier.
- Logros de **plataforma** + **box** para empujar clases y eventos.
- **Progreso** en la barra; **Perfil** público; **Cuenta / Inventario / Avisos** en ⋯.
- **RMs** por `activity_type_id`.
- Publicación gradual con flag; schema vía Lovable usando el checklist de la §12.
