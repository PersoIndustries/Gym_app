import { useEffect, useRef } from "react";
import { PING_EVERY_MS, shouldPing } from "@/lib/access/usage-metrics";
import { touchActivity } from "@/lib/data/metrics";

/** Latido de uso: al abrir la app y cada ~5 min mientras está visible, para las métricas de plataforma. */
export function useActivityPing(userId: string | null, tenantId: string | null, ready: boolean) {
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!userId || !ready) return;
    let last = 0;
    const ping = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      const now = Date.now();
      if (!shouldPing(now, last)) return;
      last = now;
      const open = opened.current !== userId;
      opened.current = userId;
      void touchActivity(tenantId, open);
    };
    ping();
    const id = setInterval(ping, PING_EVERY_MS);
    document.addEventListener("visibilitychange", ping);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", ping);
    };
  }, [userId, tenantId, ready]);
}
