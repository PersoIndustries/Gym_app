/** Preferencia de inicio de semana del box (índice JS: 0=domingo, 1=lunes). */
export type WeekStartsOn = 0 | 1;
export const DEFAULT_WEEK_STARTS_ON: WeekStartsOn = 1;

export function normalizeWeekStartsOn(value: unknown): WeekStartsOn {
  return value === 0 ? 0 : 1;
}

/** Días desde el inicio de semana configurado hasta `date` (0 = primer día). */
export function daysFromWeekStart(date: Date, weekStartsOn: WeekStartsOn = DEFAULT_WEEK_STARTS_ON): number {
  return (date.getDay() - weekStartsOn + 7) % 7;
}

const SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;
const NARROW = ["D", "L", "M", "X", "J", "V", "S"] as const;

/** Cabeceras del grid semanal/mensual según el día de inicio. */
export function weekDayLabels(weekStartsOn: WeekStartsOn = DEFAULT_WEEK_STARTS_ON, format: "short" | "narrow" = "short"): string[] {
  const labels = format === "narrow" ? NARROW : SHORT;
  return [...labels.slice(weekStartsOn), ...labels.slice(0, weekStartsOn)];
}
