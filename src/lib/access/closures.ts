import { dayKey } from "./events";

export interface ClosureForm { title: string; description: string; starts_at: string; ends_at: string; kind: string; blocks_classes: boolean; open_plan_ids: string[] }
export interface ClosureLike { starts_at: string; ends_at: string; blocks_classes: boolean; open_plan_ids?: string[] | null }

/** Por qué no se puede guardar un cierre, o null; espejo de SQL `validate_gym_event`. */
export function closureError(f: ClosureForm): string | null {
  const title = f.title.trim();
  if (!title || title.length > 120) return "Escribe un título de hasta 120 caracteres";
  const s = new Date(f.starts_at).getTime(), e = new Date(f.ends_at).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return "Elige las fechas de inicio y fin";
  if (e <= s) return "El final debe ser posterior al inicio";
  return null;
}
/** Formulario vacío para un día: de 00:00 a 23:59 de ese día. */
export const emptyClosure = (day: string): ClosureForm => ({ title: "", description: "", starts_at: `${day}T00:00`, ends_at: `${day}T23:59`, kind: "closure", blocks_classes: true, open_plan_ids: [] });
export const closureLabel = (e: { blocks_classes: boolean }) => (e.blocks_classes ? "Cerrado" : "Vacaciones");
/** Nombres de las cuotas que pueden entrar durante el cierre (informativo); ignora cuotas borradas. */
export function openPlanNames(e: ClosureLike, plans: readonly { id: string; name: string }[]): string[] {
  const ids = e.open_plan_ids ?? [];
  return plans.filter(p => ids.includes(p.id)).map(p => p.name).sort((a, b) => a.localeCompare(b, "es"));
}
/** Estado del día en el calendario de cierres: cerrado gana a vacaciones. */
export function dayClosure(list: readonly ClosureLike[], day: string): "closed" | "holiday" | null {
  const on = list.filter(e => dayKey(new Date(e.starts_at)) <= day && dayKey(new Date(e.ends_at)) >= day);
  return on.some(e => e.blocks_classes) ? "closed" : on.length ? "holiday" : null;
}
/** Vigentes y próximos primero (por inicio), los ya terminados al final (el más reciente antes). */
export function sortClosures<T extends ClosureLike>(list: readonly T[], now: Date): T[] {
  const past = (e: T) => new Date(e.ends_at).getTime() < now.getTime();
  return [...list].sort((a, b) => Number(past(a)) - Number(past(b)) || (past(a) ? new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime() : new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()));
}
