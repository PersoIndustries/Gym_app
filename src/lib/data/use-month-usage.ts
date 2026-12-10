import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/lib/auth/session";
import { classUsageQuery, myPlanQuery } from "./gym";
import { madridMonth, monthUsed, monthWindow } from "@/lib/access/usage";

/** Clases que el socio ya ha gastado en el mes de una clase (sin contar esa clase); sin argumento, el mes actual. Solo consulta si su cuota tiene tope mensual. */
export function useMonthUsage(from: Date, to: Date) {
  const { tenantId, user } = useSession();
  const { data: plan } = useQuery(myPlanQuery(tenantId, user?.id));
  const w = monthWindow(from, to);
  const { data: rows = [] } = useQuery(classUsageQuery(tenantId, user?.id, w.from, w.to, plan?.monthly_class_limit != null));
  return (c?: { id: string; starts_at: string }) => c ? monthUsed(rows, madridMonth(c.starts_at), c.id) : monthUsed(rows, madridMonth(new Date()));
}
