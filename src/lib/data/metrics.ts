/** Métricas de plataforma: todo sale de la RPC `platform_metrics` (solo equipo de plataforma). */
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface MetricDay {
  day: string; active: number; opens: number; peak: number; logins: number; signups: number; joins: number;
  bookings: number; classes: number; capacity: number; spots: number; attended: number; absent: number; notices: number;
}
export interface MetricHour { hour: number; users: number; bookings: number }
export interface MetricTenant {
  id: string; name: string; status: string; plan_id: string | null;
  members: number; staff: number; activity_types: number; member_plans: number;
  max_members: number | null; max_staff: number | null; max_activity_types: number | null; max_member_plans: number | null;
  pending_requests: number; active_today: number; active_7d: number; active_30d: number; new_members: number;
  classes: number; capacity: number; spots: number; attended: number;
}
export interface MetricTotals {
  days: number; tracking_since: string | null; online_now: number; active_today: number; active_7d: number; active_30d: number;
  logins_today: number; logins_month: number; logins_30d: number;
  users_total: number; users_signed_30d: number; users_signed_month: number; providers: Record<string, number>;
  db_bytes: number; storage_bytes: number; storage_objects: number; push_devices: number; push_users: number;
  notices_pending: number; notices_queued: number; notices_expired_7d: number; connections_active: number; notices_24h: number; notices_7d: number; connections: number; max_connections: number;
}
export interface PlatformMetrics { days: MetricDay[]; hours: MetricHour[]; tenants: MetricTenant[]; totals: MetricTotals }

export const METRIC_PERIODS = [7, 30, 90] as const;
export type MetricPeriod = (typeof METRIC_PERIODS)[number];
export const asPeriod = (n: unknown): MetricPeriod => (METRIC_PERIODS.includes(Number(n) as MetricPeriod) ? (Number(n) as MetricPeriod) : 30);

export const platformMetricsQuery = (days: MetricPeriod, tenantId: string | null, enabled: boolean) =>
  queryOptions({
    queryKey: ["platform-metrics", days, tenantId],
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async (): Promise<PlatformMetrics> => {
      const r = await supabase.rpc("platform_metrics", tenantId ? { _days: days, _tenant: tenantId } : { _days: days });
      if (r.error) throw new Error(r.error.message || "No se pudieron cargar las métricas");
      const ops = await supabase.rpc("platform_ops_now");
      if (ops.error) throw new Error(ops.error.message || "No se pudieron cargar las métricas");
      const data = r.data as unknown as PlatformMetrics;
      return { ...data, totals: { ...data.totals, ...(ops.data as unknown as Pick<MetricTotals, "connections_active" | "notices_queued" | "notices_expired_7d">) } };
    },
  });

/** Registra que la persona está usando la app (una fila por hora); los fallos no molestan a nadie. */
export async function touchActivity(tenantId: string | null, open: boolean) {
  const r = await supabase.rpc("touch_activity", tenantId ? { _tenant: tenantId, _open: open } : { _open: open });
  if (r.error) console.warn("[activity]", r.error.message);
}
