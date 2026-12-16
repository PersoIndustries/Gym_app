/** Reglas puras de las métricas de plataforma: nivel de uso frente a un tope y formato de cifras. */
export type UsageLevel = "ok" | "warn" | "full" | "unlimited";

/** Aviso a partir del 80 % del tope; lleno al 100 %. Sin tope (null) = ilimitado. */
export const WARN_RATIO = 0.8;

export function usageLevel(used: number, max: number | null | undefined): UsageLevel {
  if (max === null || max === undefined) return "unlimited";
  if (max <= 0 || used >= max) return "full";
  return used / max >= WARN_RATIO ? "warn" : "ok";
}

export function usagePct(used: number, max: number | null | undefined): number {
  if (!max || max <= 0) return 0;
  return Math.min(100, Math.round((used / max) * 100));
}

/** Ocupación de clases: plazas reservadas sobre aforo total. */
export function occupancyPct(spots: number, capacity: number): number | null {
  return capacity > 0 ? Math.round((spots / capacity) * 100) : null;
}

/** Asistencia confirmada sobre plazas reservadas. */
export function attendancePct(attended: number, spots: number): number | null {
  return spots > 0 ? Math.round((attended / spots) * 100) : null;
}

export function fmtBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(0, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toLocaleString("es-ES", { maximumFractionDigits: 1 })} MB`;
  return `${(bytes / 1024 ** 3).toLocaleString("es-ES", { maximumFractionDigits: 2 })} GB`;
}

/**
 * Topes de referencia del plan gratuito de Supabase (orientativos: el plan contratado puede ser otro).
 * Se muestran solo como referencia para anticipar cortes.
 */
export const REFERENCE_LIMITS = { dbBytes: 500 * 1024 ** 2, storageBytes: 1024 ** 3, monthlyUsers: 50_000 } as const;

/** Cada cuánto registra la app que la persona sigue usándola. */
export const PING_EVERY_MS = 5 * 60_000;
export function shouldPing(now: number, last: number): boolean {
  return now - last >= PING_EVERY_MS - 30_000;
}
