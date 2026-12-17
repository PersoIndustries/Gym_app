import { describe, expect, it } from "vitest";
import { asMonth, atRisk, exportSheets, filterMembers, quotaReached, repeatAbsent, safeCell, shiftMonth, weakSlots, type GymMember, type GymMetrics } from "./gym-metrics";

const member = (over: Partial<GymMember> = {}): GymMember => ({
  name: "Ana", role: "athlete", status: "active", is_new: false, attended: 0, absent: 0, booked: 0, by_activity: {},
  last_class: null, last_seen: null, plans: "Mensual", has_plan: true, monthly_limit: null, weekly_limit: null, max_week: 0, ...over,
});

describe("métricas del gimnasio", () => {
  it("el mes es natural y un valor inválido cae en el mes actual", () => {
    const now = new Date(2026, 11, 17);
    expect(asMonth("2026-10", now)).toBe("2026-10");
    expect(asMonth("2026-13", now)).toBe("2026-12");
    expect(asMonth("2030-01", now)).toBe("2026-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });

  it("en riesgo: socio activo con cuota y sin venir a clase en el mes", () => {
    expect(atRisk(member())).toBe(true);
    expect(atRisk(member({ attended: 1 }))).toBe(false);
    expect(atRisk(member({ has_plan: false }))).toBe(false);
    expect(atRisk(member({ role: "coach" }))).toBe(false);
    expect(atRisk(member({ status: "suspended" }))).toBe(false);
  });

  it("ausencias repetidas a partir de 2 sin cancelar", () => {
    expect(repeatAbsent(member({ absent: 1 }))).toBe(false);
    expect(repeatAbsent(member({ absent: 2 }))).toBe(true);
  });

  it("tope de la cuota: mensual por reservas del mes, semanal por la semana más cargada", () => {
    expect(quotaReached(member({ monthly_limit: 16, booked: 15 }))).toBeNull();
    expect(quotaReached(member({ monthly_limit: 16, booked: 16 }))).toBe("mensual");
    expect(quotaReached(member({ weekly_limit: 3, max_week: 3 }))).toBe("semanal");
    expect(quotaReached(member({ monthly_limit: 0, weekly_limit: 0 }))).toBeNull();
  });

  it("franjas flojas: ocupación media por debajo del 30 %", () => {
    const slots = [
      { weekday: 1, hour: 7, classes: 4, capacity: 40, spots: 8, attended: 6 },
      { weekday: 2, hour: 19, classes: 4, capacity: 40, spots: 12, attended: 10 },
      { weekday: 3, hour: 10, classes: 2, capacity: 0, spots: 0, attended: 0 },
    ];
    expect(weakSlots(slots).map((s) => [s.weekday, s.pct])).toEqual([[1, 20]]);
  });

  it("filtra por actividad y ordena por asistencias en ella", () => {
    const rows = [member({ name: "Ana", attended: 5, by_activity: { x: 1, y: 4 } }), member({ name: "Bea", attended: 3, by_activity: { x: 3 } }), member({ name: "Cai", attended: 2, by_activity: { y: 2 } })];
    expect(filterMembers(rows, "todos", "x").map((m) => m.name)).toEqual(["Bea", "Ana"]);
  });

  it("los textos exportados no pueden abrirse como fórmula", () => {
    expect(safeCell("=HYPERLINK(\"http://x\")")).toBe("'=HYPERLINK(\"http://x\")");
    expect(safeCell("@ana")).toBe("'@ana");
    expect(safeCell("Ana")).toBe("Ana");
    const m: GymMetrics = {
      totals: { month: "2026-12-01", members: 1, suspended: 0, new_members: 0, classes: 1, classes_done: 1, cancelled: 0, capacity: 10, spots: 5, bookings: 5, attended: 4, absent: 1, unmarked: 0, waitlist: 0, guests: 0, attendees: 1, app_active: 1, tracking_since: null },
      days: [], activities: [{ id: "x", name: "+Cross", classes: 1, done: 1, capacity: 10, spots: 5, attended: 4, absent: 1, people: 1 }],
      members: [member({ name: "=cmd", attended: 4, by_activity: { x: 4 } })], coaches: [], slots: [],
    };
    const sheets = exportSheets(m);
    const socios = sheets.find((s) => s.name === "Socios");
    expect(socios?.rows[0]?.[0]).toBe("'=cmd");
    expect(socios?.head.at(-1)).toBe("'+Cross");
    expect(socios?.rows[0]?.at(-1)).toBe(4);
    expect(sheets.find((s) => s.name === "Resumen")?.rows.find((r) => r[0] === "Ocupación media")?.[1]).toBe("50 %");
  });
});
