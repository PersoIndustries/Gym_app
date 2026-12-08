/** Reglas puras de eventos, niveles y reservas; la base de datos las aplica igual. */
export type EventScope = "box" | "community";
export type EventIntent = "going" | "interested" | "not_going";
export const EVENT_INTENT_LABEL: Record<EventIntent, string> = { going: "Voy", interested: "Me interesa", not_going: "No voy" };
export const EVENT_KIND_LABEL: Record<string, string> = { competition: "Competición", race: "Carrera", meetup: "Quedada", seminar: "Seminario", social: "Social" };
export const EVENT_FORMAT_LABEL: Record<string, string> = { individual: "Individual", pairs: "Parejas", teams: "Equipos" };

export type EventOrigin = "official" | "external" | "gym";
export const EVENT_STATUS_LABEL: Record<string, string> = { published: "Publicado", hidden: "Oculto", draft: "Borrador", pending: "Pendiente del gimnasio", review: "En revisión por Meowscle", rejected: "Rechazado" };
/** Nivel visible del evento: oficial, externo sin dueño, de un gimnasio para todos, o privado del gimnasio. */
export function eventLevelLabel(e: { scope: string; origin: string }, gym?: string | null): string {
  if (e.origin === "official") return "Oficial Meowscle";
  if (e.origin === "external") return "Evento externo";
  return e.scope === "community" ? `Comunidad${gym ? ` · ${gym}` : ""}` : "Solo socios del box";
}
export type EventActor = "platform" | "admin" | "coach";
export interface EventState { scope: string; origin: string; status: string }
/** Estado con el que se guarda un evento según quién lo escribe; espejo de `validate_event`. */
export function nextEventStatus(actor: EventActor, next: EventState, prev?: EventState | null): string {
  if (actor === "platform") return next.status;
  if (prev && prev.origin === "external" && prev.status === "published") throw new Error("Este evento externo ya está publicado: solo Meowscle puede cambiarlo");
  if (actor === "coach") {
    if (prev && prev.status !== "pending" && prev.status !== "rejected") throw new Error("Solo el admin puede editar eventos aprobados");
    return "pending";
  }
  if (next.scope === "community") {
    if (!["published", "pending", "review"].includes(next.status)) return next.status;
    return prev && prev.scope === "community" && prev.status === "published" && prev.origin === next.origin ? "published" : "review";
  }
  return next.status === "review" ? "published" : next.status;
}

export interface EventLike { scope: EventScope | string; status: string; tenant_id: string | null; activity_type_ids?: string[] }

/** ¿Puede ver este evento alguien de estos boxes? (sin sesión: memberTenants = []) */
export function canSeeEvent(e: EventLike, memberTenants: string[]): boolean {
  if (e.scope === "community" && e.status === "published") return true;
  return !!e.tenant_id && memberTenants.includes(e.tenant_id);
}

/** Anuncio segmentado: destacar si la cuota del socio incluye alguna actividad del evento (o la cuota no restringe). */
export function isRelevantForPlan(eventActivities: string[], planActivities: string[] | null): boolean {
  if (!eventActivities.length) return true;
  if (!planActivities) return false;
  if (!planActivities.length) return true;
  return eventActivities.some(a => planActivities.includes(a));
}

/** El menú de espacios solo aparece cuando las reservas están activadas. */
export function facilitiesVisible(enabled: boolean, _staff: boolean): boolean { return enabled; }

export interface LevelVariant { level: string; load_kg: number | null; percent_rm: number | null; reps: string | null }
/** Variante del nivel preferido del socio, si existe. */
export function preferredVariant<T extends LevelVariant>(variants: T[], preferred: string | null | undefined): T | null {
  return (preferred && variants.find(v => v.level === preferred)) || null;
}

export type ActivityIntent = "going" | "not_going";
export const ACTIVITY_INTENT_LABEL: Record<ActivityIntent, string> = { going: "Asistiré", not_going: "No asistiré" };
/** Solo quien ha marcado «Voy» en el evento responde a sus actividades; espejo de `validate_activity_participant`. */
export function canAnswerActivity(eventIntent: string | null | undefined): boolean { return eventIntent === "going"; }
/** Enlaces de una actividad: uno por línea, solo https y como máximo 5; espejo de `validate_event_activity`. */
export function parseActivityLinks(text: string): string[] {
  const links = text.split(/\s+/).map(s => s.trim()).filter(Boolean);
  if (links.length > 5) throw new Error("Máximo 5 enlaces");
  for (const l of links) if (!/^https:\/\/\S+$/.test(l) || l.length > 500) throw new Error("Los enlaces deben empezar por https://");
  return links;
}
/** «Busco pareja» solo existe en eventos por parejas o equipos; espejo de `validate_participant`. */
export function eventPartnerAllowed(e: { format: string }): boolean { return e.format !== "individual"; }
/** En una actividad, solo si quien la creó lo activó; espejo de `validate_activity_participant`. */
export function activityPartnerAllowed(a: { allow_partner: boolean }): boolean { return a.allow_partner; }
