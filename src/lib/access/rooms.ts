/** Reglas puras del calendario de salas (staff). */
export type Slot = { id: string; starts_at: string; ends_at: string; status: string; facility_id?: string | null; coach_id?: string | null };
const overlap = (a: Slot, b: Slot) => new Date(a.starts_at) < new Date(b.ends_at) && new Date(b.starts_at) < new Date(a.ends_at);
/** Ids de clases que se solapan en la misma sala o con el mismo profesor (las canceladas no cuentan). */
export function conflicts(list: Slot[]) {
  const room = new Set<string>(), coach = new Set<string>();
  const live = list.filter(c => c.status !== "cancelled");
  live.forEach((a, i) => live.slice(i + 1).forEach(b => {
    if (!overlap(a, b)) return;
    if (a.facility_id && a.facility_id === b.facility_id) { room.add(a.id); room.add(b.id); }
    if (a.coach_id && a.coach_id === b.coach_id) { coach.add(a.id); coach.add(b.id); }
  }));
  return { room, coach };
}
