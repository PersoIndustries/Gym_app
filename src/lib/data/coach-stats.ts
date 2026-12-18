import { queryOptions } from "@tanstack/react-query";
import { monthTotals, type CoachClass, type CoachMonthStats } from "@/lib/access/coach-stats";
import { supabase } from "@/integrations/supabase/client";
import { result } from "@/lib/data/gym";

const monthRange = (offset: number) => {
  const d = new Date();
  return { from: new Date(d.getFullYear(), d.getMonth() + offset, 1), to: new Date(d.getFullYear(), d.getMonth() + offset + 1, 1) };
};

/** Clases de los últimos 6 meses donde el usuario es el profesor asignado, con reservas y asistencia. */
export const coachStatsQuery = (tenant: string | null, user: string | undefined, enabled: boolean) => queryOptions({
  queryKey: ["coach-stats", tenant, user],
  enabled: enabled && !!tenant && !!user,
  queryFn: async (): Promise<CoachMonthStats[]> => {
    if (!tenant || !user) return [];
    const { from } = monthRange(-5);
    const { to } = monthRange(0);
    const classes = result(await supabase.from("classes").select("id,title,starts_at,ends_at,capacity,status").eq("tenant_id", tenant).eq("coach_id", user).gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()).order("starts_at"));
    const ids = classes.map((c) => c.id);
    const enrollments = ids.length
      ? result(await supabase.from("class_enrollments").select("class_id,status,intent,attended").eq("tenant_id", tenant).in("class_id", ids))
      : [];
    const byClass = new Map<string, { going: number; attended: number; absent: number }>();
    for (const e of enrollments) {
      const cur = byClass.get(e.class_id) ?? { going: 0, attended: 0, absent: 0 };
      if (e.status === "booked" && e.intent === "going") cur.going += 1;
      if (e.attended === true) cur.attended += 1;
      if (e.attended === false) cur.absent += 1;
      byClass.set(e.class_id, cur);
    }
    const rows: CoachClass[] = classes.map((c) => ({ ...c, ...(byClass.get(c.id) ?? { going: 0, attended: 0, absent: 0 }) }));
    return [0, -1, -2, -3, -4, -5].map((offset) => {
      const range = monthRange(offset);
      const list = rows.filter((c) => {
        const t = new Date(c.starts_at);
        return t >= range.from && t < range.to;
      });
      return { from: range.from, classes: list, ...monthTotals(list) };
    });
  },
});
