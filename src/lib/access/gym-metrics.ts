/** Reglas puras de Gestión > Métricas: mes natural, socios en riesgo, franjas flojas y filas de exportación. */
import { attendancePct, occupancyPct } from "@/lib/access/usage-metrics";

export interface GymTotals {
  month: string; members: number; suspended: number; new_members: number; classes: number; classes_done: number; cancelled: number;
  capacity: number; spots: number; bookings: number; attended: number; absent: number; unmarked: number; waitlist: number; guests: number;
  attendees: number; app_active: number; tracking_since: string | null;
}
export interface GymDay { day: string; classes: number; spots: number; attended: number; absent: number; app_active: number }
export interface GymActivity { id: string; name: string; classes: number; done: number; capacity: number; spots: number; attended: number; absent: number; people: number }
export interface GymMember {
  name: string; role: string; status: string; is_new: boolean; attended: number; absent: number; booked: number;
  by_activity: Record<string, number>; last_class: string | null; last_seen: string | null;
  plans: string | null; has_plan: boolean; monthly_limit: number | null; weekly_limit: number | null; max_week: number;
}
export interface GymCoach { name: string; classes: number; capacity: number; spots: number; attended: number }
export interface GymSlot { weekday: number; hour: number; classes: number; capacity: number; spots: number; attended: number }
export interface GymMetrics { totals: GymTotals; days: GymDay[]; activities: GymActivity[]; members: GymMember[]; coaches: GymCoach[]; slots: GymSlot[] }

/** Mes natural como «2026-12». Un valor inválido o futuro lejano cae en el mes actual. */
export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
export function asMonth(value: unknown, now: Date): string {
  const current = monthKey(now);
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return current;
  return value > shiftMonth(current, 1) || value < "2020-01" ? current : value;
}
export function shiftMonth(key: string, by: number): string {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y ?? 2020, (m ?? 1) - 1 + by, 1));
}
export const monthLabel = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  const text = new Date(y ?? 2020, (m ?? 1) - 1, 1).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Ausencias sin cancelar a partir de las cuales se señala al socio. */
export const REPEAT_ABSENCES = 2;
/** Ocupación media por debajo de la cual una franja se considera floja. */
export const WEAK_OCCUPANCY = 30;

const isAthlete = (m: GymMember) => m.role === "athlete" && m.status === "active";
/** En riesgo: socio activo con cuota que no ha venido a ninguna clase en el mes. */
export const atRisk = (m: GymMember) => isAthlete(m) && m.has_plan && m.attended === 0;
export const repeatAbsent = (m: GymMember) => m.absent >= REPEAT_ABSENCES;
/** Tope alcanzado: gasta clase cada reserva o lista de espera. Un tope 0 (sin clases) no cuenta. */
export function quotaReached(m: GymMember): "mensual" | "semanal" | null {
  if (m.monthly_limit !== null && m.monthly_limit > 0 && m.booked >= m.monthly_limit) return "mensual";
  if (m.weekly_limit !== null && m.weekly_limit > 0 && m.max_week >= m.weekly_limit) return "semanal";
  return null;
}

export const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;
export const slotLabel = (s: Pick<GymSlot, "weekday" | "hour">) => `${WEEKDAYS[s.weekday - 1] ?? "Día"} ${String(s.hour).padStart(2, "0")}:00`;
/** Franjas con aforo y ocupación media por debajo del umbral, de menor a mayor ocupación. */
export function weakSlots(slots: GymSlot[]): (GymSlot & { pct: number })[] {
  return slots.flatMap((s) => {
    const pct = occupancyPct(s.spots, s.capacity);
    return pct !== null && pct < WEAK_OCCUPANCY ? [{ ...s, pct }] : [];
  }).sort((a, b) => a.pct - b.pct || b.classes - a.classes);
}
export const busiestSlots = (slots: GymSlot[], top = 5) => [...slots].sort((a, b) => b.spots - a.spots).filter((s) => s.spots > 0).slice(0, top);

/** Asistencias del socio en una actividad (o en todas). */
export const attendedIn = (m: GymMember, activity: string | null) => (activity ? (m.by_activity[activity] ?? 0) : m.attended);
export type MemberFilter = "todos" | "riesgo" | "ausencias" | "tope";
export function filterMembers(members: GymMember[], filter: MemberFilter, activity: string | null): GymMember[] {
  const rows = members.filter((m) =>
    filter === "riesgo" ? atRisk(m) : filter === "ausencias" ? repeatAbsent(m) : filter === "tope" ? quotaReached(m) !== null : !activity || attendedIn(m, activity) > 0);
  return rows.sort((a, b) => attendedIn(b, activity) - attendedIn(a, activity) || a.name.localeCompare(b.name, "es"));
}

/** Un texto que empieza por = + - @ se abriría como fórmula en una hoja de cálculo: se neutraliza. */
export const safeCell = (text: string) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);

const pct = (v: number | null) => (v === null ? "—" : `${v} %`);
const dateText = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Madrid" }) : "—");
const ROLE: Record<string, string> = { athlete: "Socio", coach: "Profesor", admin: "Admin" };
export const roleLabel = (role: string) => ROLE[role] ?? role;

export type Cell = string | number;
export interface ExportSheet { name: string; head: string[]; rows: Cell[][] }

/** Hojas de la exportación: las mismas cifras que la pantalla, con los textos neutralizados. */
export function exportSheets(m: GymMetrics): ExportSheet[] {
  const t = m.totals;
  return [
    { name: "Resumen", head: ["Dato", "Valor"], rows: [
      ["Mes", monthLabel(t.month.slice(0, 7))], ["Miembros activos", t.members], ["Activos en la app", t.app_active], ["Han venido a clase", t.attendees],
      ["Altas del mes", t.new_members], ["Suspendidos", t.suspended], ["Clases programadas", t.classes], ["Clases impartidas", t.classes_done],
      ["Clases canceladas", t.cancelled], ["Reservas", t.bookings], ["Ocupación media", pct(occupancyPct(t.spots, t.capacity))],
      ["Asistencias", t.attended], ["Ausencias", t.absent], ["Sin pasar lista", t.unmarked], ["Asistencia sobre reservas", pct(attendancePct(t.attended, t.attended + t.absent))],
      ["Lista de espera", t.waitlist], ["Invitados", t.guests],
    ] },
    { name: "Por actividad", head: ["Actividad", "Clases", "Impartidas", "Reservas", "Asistencias", "Ausencias", "Ocupación", "Personas distintas"],
      rows: m.activities.map((a) => [safeCell(a.name), a.classes, a.done, a.spots, a.attended, a.absent, pct(occupancyPct(a.spots, a.capacity)), a.people]) },
    { name: "Socios", head: ["Nombre", "Rol", "Estado", "Cuota", "Asistencias", "Ausencias", "Reservas", "Última clase", "Última vez en la app", "Aviso", ...m.activities.map((a) => safeCell(a.name))],
      rows: filterMembers([...m.members], "todos", null).map((x) => [
        safeCell(x.name), roleLabel(x.role), x.status === "suspended" ? "Suspendido" : "Activo", safeCell(x.plans ?? "Sin cuota"), x.attended, x.absent, x.booked,
        dateText(x.last_class), dateText(x.last_seen),
        [atRisk(x) ? "Sin venir este mes" : "", repeatAbsent(x) ? "Ausencias repetidas" : "", quotaReached(x) ? `Tope ${quotaReached(x)} alcanzado` : ""].filter(Boolean).join(" · "),
        ...m.activities.map((a) => x.by_activity[a.id] ?? 0),
      ]) },
    { name: "Profesores", head: ["Profesor", "Clases impartidas", "Reservas", "Asistencias", "Ocupación"],
      rows: m.coaches.map((c) => [safeCell(c.name), c.classes, c.spots, c.attended, pct(occupancyPct(c.spots, c.capacity))]) },
    { name: "Horarios", head: ["Franja", "Clases", "Reservas", "Asistencias", "Ocupación"],
      rows: m.slots.map((s) => [slotLabel(s), s.classes, s.spots, s.attended, pct(occupancyPct(s.spots, s.capacity))]) },
  ];
}
