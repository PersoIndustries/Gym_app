/** Visibilidad de los comunicados. Espejo de SQL `announcement_until`, `set_announcement_visibility` y la política de lectura de `gym_announcements`. */
export const DEFAULT_VISIBLE_DAYS = 7;
export const MAX_VISIBLE_DAYS = 60;
export type AnnouncementWindow = { hidden_at: string | null; visible_until: string };
export type AnnouncementState = "visible" | "hidden" | "expired";

const DAY = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" });
/** Día de calendario (AAAA-MM-DD) en hora peninsular. */
export const madridDay = (at: Date) => DAY.format(at);
export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const defaultUntil = (now: Date) => addDays(madridDay(now), DEFAULT_VISIBLE_DAYS);

/** Oculto a mano manda sobre la fecha; si no, se muestra hasta que termina su último día. */
export function announcementState(a: AnnouncementWindow, now: Date): AnnouncementState {
  if (a.hidden_at) return "hidden";
  return new Date(a.visible_until).getTime() > now.getTime() ? "visible" : "expired";
}
export const visibleAnnouncements = <T extends AnnouncementWindow>(list: readonly T[], now: Date) => list.filter((a) => announcementState(a, now) === "visible");

/** Último día en que se muestra: `visible_until` es el inicio del día siguiente. */
export const lastVisibleDay = (visibleUntil: string) => madridDay(new Date(new Date(visibleUntil).getTime() - 1));

/** Por qué no vale una fecha «visible hasta», o null. */
export function untilError(until: string, now: Date): string | null {
  const today = madridDay(now);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) return "Elige hasta qué día se muestra el comunicado";
  if (until < today) return "La fecha de visibilidad no puede ser anterior a hoy";
  if (until > addDays(today, MAX_VISIBLE_DAYS)) return `Un comunicado puede mostrarse como máximo ${MAX_VISIBLE_DAYS} días`;
  return null;
}
