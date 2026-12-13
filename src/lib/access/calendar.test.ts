import { describe, expect, it } from "vitest";
import { daysFromWeekStart, normalizeWeekStartsOn, weekDayLabels } from "./calendar";

describe("inicio de semana", () => {
  it("normaliza solo 0 como domingo; el resto es lunes", () => {
    expect(normalizeWeekStartsOn(0)).toBe(0);
    expect(normalizeWeekStartsOn(1)).toBe(1);
    expect(normalizeWeekStartsOn(null)).toBe(1);
    expect(normalizeWeekStartsOn(undefined)).toBe(1);
    expect(normalizeWeekStartsOn(2)).toBe(1);
  });
  it("cuenta días desde lunes o domingo", () => {
    const mon = new Date(2027, 2, 1); // lunes
    const sun = new Date(2027, 1, 28); // domingo
    expect(daysFromWeekStart(mon, 1)).toBe(0);
    expect(daysFromWeekStart(mon, 0)).toBe(1);
    expect(daysFromWeekStart(sun, 0)).toBe(0);
    expect(daysFromWeekStart(sun, 1)).toBe(6);
  });
  it("rota las cabeceras del grid", () => {
    expect(weekDayLabels(1)).toEqual(["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]);
    expect(weekDayLabels(0)).toEqual(["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]);
    expect(weekDayLabels(0, "narrow")[0]).toBe("D");
  });
});
