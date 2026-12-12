import type { Intent } from "./attendance";

export function classState(c: { status: string; starts_at: string; ends_at: string }, now = new Date()) {
  if (c.status === "cancelled") return "cancelled";
  if (new Date(c.ends_at).getTime() <= now.getTime()) return "finished";
  if (new Date(c.starts_at).getTime() <= now.getTime()) return "live";
  return "pending";
}
export const STATE_LABEL = { cancelled: "Cancelada", finished: "Terminada", live: "En curso", pending: "Pendiente" };
export const STATE_STYLE = { cancelled: "bg-destructive/10 text-destructive", finished: "bg-muted text-muted-foreground", live: "bg-success/15 text-success", pending: "bg-secondary text-secondary-foreground" };
export const INTENT_STYLE: Record<Intent, string> = {
  going: "border-success/40 bg-success/15 text-success hover:bg-success/25",
  maybe: "border-warning/40 bg-warning/15 text-warning hover:bg-warning/25",
  not_going: "border-destructive/25 bg-destructive/10 text-destructive hover:bg-destructive/15",
};
export function isUpcomingEnrollment(c: { ends_at: string; status: string }, mine: { intent: string; status: string } | undefined, now = new Date()) {
  return !!mine && (mine.intent === "maybe" || (mine.intent !== "not_going" && ["booked", "waitlist"].includes(mine.status))) && c.status !== "cancelled" && new Date(c.ends_at) > now;
}
type Mine = { intent: string; status: string } | undefined;
export const isMyClass = (mine: Mine) => !!mine && mine.intent !== "not_going" && ["booked", "waitlist", "attended"].includes(mine.status);
/** Orden para socios: próximas/en curso primero, después terminadas en las que participó, al final terminadas sin participar. */
export function sortForAthlete<T extends { id: string; starts_at: string; ends_at: string; status: string }>(list: T[], mine: Record<string, Mine>, now = new Date()) {
  const rank = (c: T) => { const st = classState(c, now); if (st === "pending" || st === "live") return 0; return isMyClass(mine[c.id]) ? 1 : 2; };
  return [...list].sort((a, b) => rank(a) - rank(b) || new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
}
/** Última clase terminada (últimas 24 h) en la que participó el socio, para la foto finish. */
export function recentFinished<T extends { id: string; ends_at: string; status: string }>(list: T[], mine: Record<string, Mine>, now = new Date()) {
  return list.filter(c => c.status !== "cancelled" && isMyClass(mine[c.id]) && new Date(c.ends_at) <= now && now.getTime() - new Date(c.ends_at).getTime() < 864e5).sort((a, b) => new Date(b.ends_at).getTime() - new Date(a.ends_at).getTime())[0];
}
/** Clase puntual (fuera del horario fijo): devuelve por qué no se puede crear, o null. */
export function newClassError(c: { title: string; start: Date; durationMin: number; capacity: number; minAttendees: number }, now = new Date()): string | null {
  if (!c.title.trim()) return "Escribe el nombre de la clase";
  if (Number.isNaN(c.start.getTime())) return "Elige fecha y hora";
  if (c.start.getTime() <= now.getTime()) return "La clase debe empezar en el futuro";
  if (!Number.isInteger(c.durationMin) || c.durationMin < 5 || c.durationMin > 480) return "La duración debe estar entre 5 y 480 minutos";
  if (!Number.isInteger(c.capacity) || c.capacity < 1) return "El aforo debe ser al menos 1";
  if (!Number.isInteger(c.minAttendees) || c.minAttendees < 0 || c.minAttendees > c.capacity) return "El mínimo no puede superar el aforo";
  return null;
}
/** Instante de una fecha y hora de pared en Europe/Madrid, como `at time zone 'Europe/Madrid'` en SQL. */
export function madridInstant(day: string, time: string): Date {
  const guess = new Date(`${day}T${time.slice(0, 5)}:00Z`);
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(guess)) p[x.type] = x.value;
  const shown = Date.UTC(Number(p["year"]), Number(p["month"]) - 1, Number(p["day"]), Number(p["hour"]), Number(p["minute"]));
  return new Date(guess.getTime() - (shown - guess.getTime()));
}
export type WeekPlanState = "new" | "exists" | "closed";
export interface WeekTemplate { id: string; weekday: number; start_time: string; duration_min: number; active: boolean }
export interface WeekPlanRow<T> { template: T; day: string; start: Date; end: Date; state: WeekPlanState; closure: string | null }
/** Vista previa de «Crear semana» (espejo de SQL `_gen_week`): plantillas activas, sin repetir las ya creadas ni las que caen en un cierre. */
export function weekPlan<T extends WeekTemplate>(templates: T[], monday: string, existing: { template_id?: string | null; starts_at: string }[], closures: { title: string; starts_at: string; ends_at: string; blocks_classes: boolean }[]): WeekPlanRow<T>[] {
  const base = new Date(`${monday}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return [];
  return templates.filter(t => t.active).map((t): WeekPlanRow<T> => {
    const d = new Date(base); d.setUTCDate(base.getUTCDate() + ((t.weekday - base.getUTCDay() + 7) % 7));
    const day = d.toISOString().slice(0, 10);
    const start = madridInstant(day, t.start_time); const end = new Date(start.getTime() + t.duration_min * 60000);
    const made = existing.some(c => c.template_id === t.id && new Date(c.starts_at).getTime() === start.getTime());
    const closed = closures.find(e => e.blocks_classes && new Date(e.starts_at) < end && new Date(e.ends_at) > start);
    return { template: t, day, start, end, state: made ? "exists" : closed ? "closed" : "new", closure: !made && closed ? closed.title : null };
  }).sort((a, b) => a.start.getTime() - b.start.getTime());
}
/** What deleting a class takes with it (mirrors SQL `notify_class_deleted`: only a class that has not started announces its removal). */
export function deleteImpact(c: { status: string; starts_at: string; ends_at: string }, attendees: readonly { status: string; intent: string }[], now = new Date()) {
  const going = attendees.filter(a => a.intent === "going" && a.status !== "cancelled");
  const waiting = going.filter(a => a.status === "waitlist").length;
  const people = going.length;
  const state = classState(c, now);
  const notified = state === "pending" && people > 0;
  const plural = people === 1 ? "persona apuntada" : "personas apuntadas";
  const lines = ["La clase desaparece del calendario junto con su entreno. No se puede deshacer."];
  if (people > 0) lines.push(`Hay ${people} ${plural}${waiting ? ` (${waiting} en lista de espera)` : ""}. Sus reservas se borran y dejan de contar en su tope semanal y mensual.`);
  if (notified) lines.push("Recibirán un aviso de que la clase se ha eliminado.");
  if (people > 0 && state === "finished") lines.push("También se borra de su historial de asistencias.");
  return { people, waiting, state, notified, needsAck: people > 0, suggestCancel: notified, lines };
}
