import { describe, expect, it } from "vitest";
import { closureError, closureLabel, dayClosure, emptyClosure, openPlanNames, sortClosures } from "./closures";

const plans = [{ id: "p", name: "Premium" }, { id: "g", name: "General" }];
describe("cierres del gimnasio", () => {
  it("exige título y un final posterior al inicio", () => {
    const f = emptyClosure("2027-01-06");
    expect(closureError(f)).toBe("Escribe un título de hasta 120 caracteres");
    expect(closureError({ ...f, title: "Reyes" })).toBeNull();
    expect(closureError({ ...f, title: "Reyes", ends_at: f.starts_at })).toBe("El final debe ser posterior al inicio");
    expect(closureError({ ...f, title: "Reyes", ends_at: "" })).toBe("Elige las fechas de inicio y fin");
  });
  it("un cierre nuevo cubre el día elegido entero y no abre para ninguna cuota", () => {
    expect(emptyClosure("2027-01-06")).toMatchObject({ starts_at: "2027-01-06T00:00", ends_at: "2027-01-06T23:59", blocks_classes: true, open_plan_ids: [] });
  });
  it("muestra solo las cuotas marcadas que siguen existiendo", () => {
    const e = { starts_at: "", ends_at: "", blocks_classes: true, open_plan_ids: ["p", "borrada"] };
    expect(openPlanNames(e, plans)).toEqual(["Premium"]);
    expect(openPlanNames({ ...e, open_plan_ids: null }, plans)).toEqual([]);
  });
  it("marca cada día de un cierre de varios días y cerrado gana a vacaciones", () => {
    const closed = { starts_at: new Date(2027, 0, 5, 10).toISOString(), ends_at: new Date(2027, 0, 7, 12).toISOString(), blocks_classes: true };
    const holiday = { starts_at: new Date(2027, 0, 7, 0).toISOString(), ends_at: new Date(2027, 0, 9, 0).toISOString(), blocks_classes: false };
    expect(dayClosure([closed, holiday], "2027-01-04")).toBeNull();
    expect(dayClosure([closed, holiday], "2027-01-06")).toBe("closed");
    expect(dayClosure([closed, holiday], "2027-01-07")).toBe("closed");
    expect(dayClosure([closed, holiday], "2027-01-08")).toBe("holiday");
    expect(closureLabel(closed)).toBe("Cerrado");
    expect(closureLabel(holiday)).toBe("Vacaciones");
  });
  it("ordena próximos primero y los terminados al final", () => {
    const mk = (id: string, s: string, e: string) => ({ id, starts_at: s, ends_at: e, blocks_classes: true });
    const list = [mk("viejo", "2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z"), mk("lejos", "2027-08-01T00:00:00Z", "2027-08-02T00:00:00Z"), mk("pronto", "2027-02-01T00:00:00Z", "2027-02-02T00:00:00Z"), mk("reciente", "2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z")];
    expect(sortClosures(list, new Date("2027-01-01T00:00:00Z")).map(e => e.id)).toEqual(["pronto", "lejos", "reciente", "viejo"]);
  });
});
