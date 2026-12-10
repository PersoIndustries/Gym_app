/** Unidades de marca que puede definir el gym en un ejercicio. */
export const EXERCISE_UNITS = ["kg", "lb", "m", "km", "cal", "reps", "time"] as const;
export type ExerciseUnit = (typeof EXERCISE_UNITS)[number];

export const UNIT_LABEL: Record<ExerciseUnit, string> = {
  kg: "kg",
  lb: "lb",
  m: "m",
  km: "km",
  cal: "cal",
  reps: "reps",
  time: "tiempo",
};

export function isExerciseUnit(v: string | null | undefined): v is ExerciseUnit {
  return !!v && (EXERCISE_UNITS as readonly string[]).includes(v);
}

/** Solo peso admite cálculo de %RM → carga en clase. */
export function unitSupportsPercentRm(unit: ExerciseUnit | string | null | undefined): boolean {
  return unit === "kg" || unit === "lb";
}

export function formatMark(value: number | null | undefined, unit: ExerciseUnit | string): string {
  if (value == null || !Number.isFinite(value)) return "—";
  if (unit === "time") return formatTimeSeconds(value);
  return `${Number(value).toLocaleString("es-ES")}${unit === "reps" ? "" : ` ${UNIT_LABEL[unit as ExerciseUnit] ?? unit}`}`;
}

/** Segundos → mm:ss o h:mm:ss. */
export function formatTimeSeconds(total: number): string {
  const s = Math.max(0, Math.round(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** Acepta mm:ss, m:ss, h:mm:ss o segundos sueltos. */
export function parseTimeToSeconds(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) {
    const n = Number(t);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  const parts = t.split(":").map(Number);
  if (parts.some(p => !Number.isFinite(p) || p < 0)) return null;
  if (parts.length === 2) {
    const [m, s] = parts as [number, number];
    if (s >= 60) return null;
    const total = m * 60 + s;
    return total > 0 ? total : null;
  }
  if (parts.length === 3) {
    const [h, m, s] = parts as [number, number, number];
    if (m >= 60 || s >= 60) return null;
    const total = h * 3600 + m * 60 + s;
    return total > 0 ? total : null;
  }
  return null;
}

/** Parsea el input del socio según la unidad del ejercicio. */
export function parseMarkInput(raw: string, unit: ExerciseUnit | string): number | null {
  const t = raw.trim();
  if (!t) return null;
  if (unit === "time") return parseTimeToSeconds(t);
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function draftFromMark(value: number | null | undefined, unit: ExerciseUnit | string): string {
  if (value == null || !Number.isFinite(value)) return "";
  if (unit === "time") return formatTimeSeconds(value);
  return String(value).replace(".", ",");
}
