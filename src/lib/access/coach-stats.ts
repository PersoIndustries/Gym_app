/** Resumen de las clases de un profesor: meses, días y filas de exportación. Espejo de `coach_stats`. */

export interface CoachClass {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  status: string;
  going: number;
  attended: number;
  absent: number;
}

export interface CoachMonthStats {
  from: Date;
  done: number;
  pending: number;
  attendees: number;
  capacity: number;
  classes: CoachClass[];
}

const DAY = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" });
const TIME = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" });
const DAY_LABEL = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" });

export const madridDay = (iso: string | Date) => DAY.format(new Date(iso));
export const classTime = (iso: string) => TIME.format(new Date(iso));
export const dayHeading = (iso: string) => {
  const text = DAY_LABEL.format(new Date(iso));
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export const isDone = (c: Pick<CoachClass, "ends_at" | "status">, now = new Date()) => c.status !== "cancelled" && new Date(c.ends_at) < now;

/** Cifras del mes: las mismas que `coach_stats` (clases no canceladas; asistentes = reservas «voy» de clases ya dadas). */
export function monthTotals(classes: CoachClass[], now = new Date()): Omit<CoachMonthStats, "from" | "classes"> {
  const live = classes.filter((c) => c.status !== "cancelled");
  const done = live.filter((c) => isDone(c, now));
  return {
    done: done.length,
    pending: live.filter((c) => new Date(c.ends_at) >= now).length,
    attendees: done.reduce((a, c) => a + c.going, 0),
    capacity: done.reduce((a, c) => a + c.capacity, 0),
  };
}

export function groupByDay(classes: CoachClass[]): { day: string; label: string; classes: CoachClass[] }[] {
  const map = new Map<string, CoachClass[]>();
  for (const c of [...classes].sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
    const day = madridDay(c.starts_at);
    map.set(day, [...(map.get(day) ?? []), c]);
  }
  return [...map.entries()].map(([day, rows]) => ({ day, label: dayHeading(rows[0]!.starts_at), classes: rows }));
}

export const monthTitle = (from: Date) => {
  const text = from.toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export function exportSheets(months: CoachMonthStats[]) {
  const summary = {
    name: "Resumen",
    head: ["Mes", "Clases impartidas", "Pendientes", "Asistentes", "Aforo", "Ocupación"],
    rows: months.map((m) => {
      const occ = m.capacity ? `${Math.round((m.attendees / m.capacity) * 100)} %` : "—";
      return [monthTitle(m.from), m.done, m.pending, m.attendees, m.capacity, occ];
    }),
  };
  const detail = {
    name: "Clases",
    head: ["Mes", "Día", "Hora", "Clase", "Estado", "Reservas", "Asistieron", "Faltaron", "Aforo"],
    rows: months.flatMap((m) => m.classes.map((c) => [
      monthTitle(m.from),
      madridDay(c.starts_at),
      classTime(c.starts_at),
      c.title,
      c.status === "cancelled" ? "Cancelada" : isDone(c) ? "Impartida" : "Pendiente",
      c.going,
      c.attended,
      c.absent,
      c.capacity,
    ])),
  };
  return [summary, detail];
}
