import { describe, expect, it } from "vitest";
import { exportSheets, groupByDay, monthTotals, type CoachClass } from "./coach-stats";

const cls = (over: Partial<CoachClass> = {}): CoachClass => ({
  id: "1", title: "WOD", starts_at: "2026-12-18T18:00:00.000Z", ends_at: "2026-12-18T19:00:00.000Z",
  capacity: 12, status: "scheduled", going: 8, attended: 7, absent: 1, ...over,
});

describe("datos del profesor", () => {
  it("el mes cuenta impartidas, pendientes y asistentes como coach_stats", () => {
    const now = new Date("2026-12-18T20:00:00.000Z");
    const totals = monthTotals([
      cls(),
      cls({ id: "2", starts_at: "2026-12-19T18:00:00.000Z", ends_at: "2026-12-19T19:00:00.000Z", going: 4 }),
      cls({ id: "3", status: "cancelled", going: 10 }),
    ], now);
    expect(totals).toEqual({ done: 1, pending: 1, attendees: 8, capacity: 12 });
  });

  it("agrupa las clases por día de Madrid", () => {
    const days = groupByDay([
      cls({ id: "b", starts_at: "2026-12-18T19:00:00.000Z" }),
      cls({ id: "a", starts_at: "2026-12-18T07:00:00.000Z" }),
      cls({ id: "c", starts_at: "2026-12-19T18:00:00.000Z" }),
    ]);
    expect(days.map((d) => d.day)).toEqual(["2026-12-18", "2026-12-19"]);
    expect(days[0]?.classes.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("la exportación lleva resumen y detalle de clases", () => {
    const sheets = exportSheets([{ from: new Date(2026, 11, 1), done: 1, pending: 0, attendees: 8, capacity: 12, classes: [cls()] }]);
    expect(sheets[0]?.rows[0]?.slice(0, 4)).toEqual(["Diciembre de 2026", 1, 0, 8]);
    expect(sheets[1]?.rows).toHaveLength(1);
  });
});
