/** Reglas puras de eventos, niveles y reservas; la base de datos las aplica igual. */
import { daysFromWeekStart, DEFAULT_WEEK_STARTS_ON, type WeekStartsOn } from "./calendar";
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

// ---- Calendario público y propuestas de organizadores externos ----
export interface EventFilter { q?: string | undefined; kind?: string | undefined; format?: string | undefined }
/** Filtro del calendario público: texto en título o lugar, tipo y formato. */
export function filterEvents<T extends { title: string; location: string | null; kind: string; format: string }>(list: readonly T[], f: EventFilter): T[] {
  const q = (f.q ?? "").trim().toLowerCase();
  return list.filter(e => (!f.kind || e.kind === f.kind) && (!f.format || e.format === f.format) && (!q || `${e.title} ${e.location ?? ""}`.toLowerCase().includes(q)));
}
const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (d: Date) => dayKey(d).slice(0, 7);
const validMonth = (ym: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(ym);
/** Mes anterior o siguiente de un «AAAA-MM». */
export function shiftMonth(ym: string, delta: number): string {
  const [y = 0, m = 1] = ym.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
}
/** Casillas del mes según el día de inicio de semana; null para los huecos anteriores al día 1. */
export function monthCells(ym: string, weekStartsOn: WeekStartsOn = DEFAULT_WEEK_STARTS_ON): (string | null)[] {
  if (!validMonth(ym)) return [];
  const [y = 0, m = 1] = ym.split("-").map(Number);
  const lead = daysFromWeekStart(new Date(y, m - 1, 1), weekStartsOn), days = new Date(y, m, 0).getDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${ym}-${pad(i + 1)}`)];
}
/** Eventos que ocurren en un día (los de varios días aparecen en todos). */
export function eventsOnDay<T extends { starts_at: string; ends_at: string }>(list: readonly T[], day: string): T[] {
  return list.filter(e => dayKey(new Date(e.starts_at)) <= day && dayKey(new Date(e.ends_at)) >= day);
}
export const safeMonth = (ym: string | undefined, now: Date) => (ym && validMonth(ym) ? ym : monthKey(now));

export interface ProposalInput { title: string; kind: string; format: string; starts_at: string; ends_at: string; location: string; url: string; description: string; organization: string; contact_name: string; contact_email: string; contact_phone: string }
/** Por qué no se puede enviar una propuesta de evento, o null; espejo de `submit_event_proposal`. */
export function proposalError(p: ProposalInput, now: Date): string | null {
  const len = (s: string) => s.trim().length;
  if (len(p.title) < 3 || len(p.title) > 120) return "Escribe un título de 3 a 120 caracteres";
  if (!(p.kind in EVENT_KIND_LABEL) || !(p.format in EVENT_FORMAT_LABEL)) return "Tipo o formato no válido";
  const s = new Date(p.starts_at).getTime(), e = new Date(p.ends_at).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return "Revisa las fechas: el final no puede ser anterior al inicio";
  if (e < now.getTime()) return "El evento ya ha terminado";
  if (len(p.location) < 2 || len(p.location) > 200) return "Indica el lugar del evento";
  if (len(p.url) && (!/^https:\/\/\S+$/.test(p.url.trim()) || len(p.url) > 500)) return "El enlace debe empezar por https://";
  if (len(p.description) > 5000) return "La descripción admite hasta 5000 caracteres";
  if (len(p.organization) > 120) return "El nombre de la organización admite hasta 120 caracteres";
  if (len(p.contact_name) < 2 || len(p.contact_name) > 120) return "Indica tu nombre";
  if (len(p.contact_email) > 255 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(p.contact_email.trim())) return "Escribe un correo válido";
  if (len(p.contact_phone) && !/^[0-9+() .-]{6,30}$/.test(p.contact_phone.trim())) return "Escribe un teléfono válido";
  return null;
}
