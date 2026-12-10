/** Consumo de clases de un socio. Espejo de SQL `require_participation_membership`: mes natural en Europe/Madrid. */
export interface UsageRow { class_id: string; title: string; starts_at: string; class_status: string; status: string; intent: string; attended: boolean | null }
export type Outcome = "attended" | "missed" | "upcoming" | "unmarked" | "waitlist" | "declined" | "cancelled";

const MONTH = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit" });
/** Mes natural de Madrid de un instante, como «2026-12». */
export const madridMonth = (iso: string | Date) => MONTH.format(new Date(iso));

/** Una reserva gasta cupo si ocupa plaza o lista de espera en una clase no cancelada; la falta también cuenta. */
export const countsTowardLimit = (r: Pick<UsageRow, "class_status" | "status" | "intent">) =>
  r.class_status !== "cancelled" && (r.status === "booked" || r.status === "waitlist") && r.intent !== "not_going";

/** Clases gastadas en un mes; `exclude` descuenta la clase que se está intentando reservar. */
export const monthUsed = (rows: UsageRow[], month: string, exclude?: string) =>
  rows.filter(r => r.class_id !== exclude && countsTowardLimit(r) && madridMonth(r.starts_at) === month).length;

export function attendanceOutcome(r: UsageRow, now = new Date()): Outcome {
  if (r.class_status === "cancelled") return "cancelled";
  if (!countsTowardLimit(r)) return "declined";
  if (r.attended === true) return "attended";
  if (r.attended === false) return "missed";
  if (r.status === "waitlist") return "waitlist";
  return new Date(r.starts_at) > now ? "upcoming" : "unmarked";
}
export const OUTCOME_LABEL: Record<Outcome, string> = { attended: "Asistió", missed: "Faltó", upcoming: "Reservada", unmarked: "Sin pasar lista", waitlist: "En espera", declined: "No fue", cancelled: "Clase cancelada" };

/** Ventana de meses completos que cubre un rango visible, con un día de margen por zona horaria. */
export function monthWindow(from: Date, to: Date) {
  const a = new Date(from.getFullYear(), from.getMonth(), 0); const b = new Date(to.getFullYear(), to.getMonth() + 1, 2);
  return { from: a.toISOString(), to: b.toISOString() };
}
