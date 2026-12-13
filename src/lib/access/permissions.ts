// Mirror of SQL has_tenant_permission(): admin has everything; a coach without
// a custom role uses tenant coach_permissions (null = COACH_DEFAULT); with a role, only its permissions.
// Legacy umbrella permissions (classes.manage, attendance.manage) imply their granular children,
// except classes.create_delete which must be granted explicitly.
export const PERMISSIONS = [
  { key: "classes.manage", group: "Clases", label: "Gestión completa de clases y WOD", help: "Incluye editar, programar WOD y ejercicios. No incluye crear ni borrar clases (eso va aparte)." },
  { key: "classes.create_delete", group: "Clases", label: "Crear y borrar clases", help: "Añadir o eliminar clases del calendario." },
  { key: "classes.edit_any", group: "Clases", label: "Editar cualquier clase", help: "Cambiar horario o aforo de todas las clases." },
  { key: "classes.edit_own", group: "Clases", label: "Editar sus clases", help: "Solo las clases donde es el profesor." },
  { key: "classes.assign_coach", group: "Clases", label: "Asignar profesor", help: "Cambiar o sustituir el profesor de una clase." },
  { key: "classes.cancel", group: "Clases", label: "Cancelar clases", help: "Cancelar o reactivar sesiones." },
  { key: "class_templates.manage", group: "Clases", label: "Horario fijo", help: "Crear y editar las plantillas semanales del box." },
  { key: "wod.manage_any", group: "WOD", label: "Programar cualquier WOD", help: "Editar el entrenamiento de todas las clases." },
  { key: "wod.manage_own", group: "WOD", label: "Programar sus WOD", help: "Solo el entrenamiento de sus clases." },
  { key: "exercises.manage", group: "WOD", label: "Biblioteca de ejercicios", help: "Crear y editar ejercicios del box." },
  { key: "levels.manage", group: "WOD", label: "Niveles del WOD", help: "Añadir o quitar niveles (RX, Open, Masters…)." },
  { key: "attendance.manage", group: "Asistencia", label: "Asistencia completa", help: "Incluye todos los permisos de asistencia." },
  { key: "attendance.manage_any", group: "Asistencia", label: "Pasar lista en cualquier clase", help: "Ideal para recepción o suplencias." },
  { key: "attendance.manage_own", group: "Asistencia", label: "Pasar lista en sus clases", help: "Solo en las clases que imparte." },
  { key: "attendance.add_participant", group: "Asistencia", label: "Apuntar socios", help: "Inscribir socios manualmente en una clase." },
  { key: "members.view", group: "Socios", label: "Ver socios", help: "Listado y ficha básica (rol, cuotas activas, estado)." },
  { key: "members.view_health", group: "Socios", label: "Ver salud", help: "Notas de lesiones y salud en ficha y lista de clase." },
  { key: "members.view_metrics", group: "Socios", label: "Ver métricas y marcas", help: "Historial de asistencia del mes y RMs." },
  { key: "members.manage_quotas", group: "Socios", label: "Asignar cuotas", help: "Añadir o quitar cuotas a socios." },
  { key: "members.manage_access", group: "Socios", label: "Suspender y dar de baja", help: "Estado active/suspended y expulsión del box." },
  { key: "members.manage_roles", group: "Socios", label: "Cambiar roles del equipo", help: "Pasar a alumno/profesor/admin y nivel custom." },
  { key: "members.review_join", group: "Socios", label: "Revisar solicitudes", help: "Aceptar o rechazar altas al box." },
  { key: "events.manage", group: "Comunidad", label: "Proponer y editar eventos", help: "Crear o editar eventos del box (siguen pendientes de aprobación)." },
  { key: "events.approve", group: "Comunidad", label: "Aprobar eventos del box", help: "Publicar o rechazar propuestas del equipo." },
  { key: "announcements.send", group: "Comunidad", label: "Comunicados", help: "Enviar avisos a todos los socios." },
  { key: "plans.manage", group: "Configuración", label: "Cuotas", help: "Crear y editar planes, precios y límites." },
  { key: "invites.manage", group: "Configuración", label: "Códigos de acceso", help: "Invitaciones y QR de entrada." },
  { key: "brand.manage", group: "Configuración", label: "Marca", help: "Nombre, logo y tema del box." },
  { key: "activities.manage", group: "Configuración", label: "Catálogo de actividades", help: "Actividades del gimnasio, modalidad y logos." },
  { key: "closures.manage", group: "Configuración", label: "Cierres y vacaciones", help: "Calendario de cierres del gimnasio." },
  { key: "settings.manage", group: "Configuración", label: "Ajustes del box", help: "Instalaciones on/off, foto finish, precios visibles y reglas de clase." },
  { key: "roles.manage", group: "Configuración", label: "Roles y permisos", help: "Defaults de Profesor y niveles custom. Poderoso: puede otorgar cualquier permiso." },
  { key: "rooms.view", group: "Espacios", label: "Ver agenda de salas", help: "Calendario de salas internas (sin configurar)." },
  { key: "rooms.manage", group: "Espacios", label: "Configurar salas", help: "Crear/renombrar salas y sala habitual por actividad." },
  { key: "facilities.manage", group: "Espacios", label: "Configurar espacios", help: "Sauna/pistas: horarios, slots y aprobación." },
  { key: "facilities.approve", group: "Espacios", label: "Aprobar reservas", help: "Aceptar o rechazar reservas pendientes." },
] as const;

export type Permission = (typeof PERMISSIONS)[number]["key"];
export const PERMISSION_GROUPS = ["Clases", "WOD", "Asistencia", "Socios", "Comunidad", "Configuración", "Espacios"] as const;

/** Defaults históricos del Profesor cuando coach_permissions es null (no incluye claves de admin). */
export const COACH_DEFAULT: Permission[] = [
  "classes.manage",
  "classes.create_delete",
  "classes.edit_any",
  "classes.edit_own",
  "classes.assign_coach",
  "classes.cancel",
  "wod.manage_any",
  "wod.manage_own",
  "exercises.manage",
  "levels.manage",
  "attendance.manage",
  "attendance.manage_any",
  "attendance.manage_own",
  "attendance.add_participant",
  "members.view",
  "members.view_health",
  "members.view_metrics",
  "events.manage",
  "rooms.view",
];

function implied(perms: readonly string[], perm: string): boolean {
  if (perms.includes(perm)) return true;
  // create/delete stays explicit: unchecking it in Roles must actually block creating classes.
  if (perms.includes("classes.manage") && perm !== "classes.create_delete" && (perm.startsWith("classes.") || perm.startsWith("wod.") || perm === "exercises.manage" || perm === "levels.manage")) return true;
  if (perms.includes("attendance.manage") && perm.startsWith("attendance.")) return true;
  return false;
}

/** customPerms: nivel personalizado; null = usar defaults del box (null en settings = COACH_DEFAULT). */
export function hasPermission(
  role: "athlete" | "coach" | "admin" | null,
  customPerms: readonly string[] | null,
  perm: Permission,
  coachDefaults: readonly string[] | null = null,
): boolean {
  if (role === "admin") return true;
  if (role !== "coach") return false;
  if (customPerms !== null) return implied(customPerms, perm);
  return implied(coachDefaults ?? COACH_DEFAULT, perm);
}

export type PermissionCheck = (permission: Permission) => boolean;

export function hasClassManagement(can: PermissionCheck): boolean {
  return PERMISSIONS.some(({ key }) => (key.startsWith("classes.") || key.startsWith("wod.") || key.startsWith("attendance.") || key === "exercises.manage") && can(key));
}

export function classPermissions(can: PermissionCheck, userId: string | null | undefined, coachId: string | null | undefined) {
  const own = !!userId && !!coachId && userId === coachId;
  return {
    edit: can("classes.edit_any") || (own && can("classes.edit_own")),
    wod: can("wod.manage_any") || (own && can("wod.manage_own")),
    attendance: can("attendance.manage_any") || (own && can("attendance.manage_own")),
    assignCoach: can("classes.assign_coach"),
    cancel: can("classes.cancel"),
    createDelete: can("classes.create_delete"),
    addParticipant: can("attendance.add_participant"),
  };
}
