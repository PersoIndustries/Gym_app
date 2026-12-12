import { describe, expect, it } from "vitest";
import { classState, deleteImpact, isUpcomingEnrollment, madridInstant, newClassError, weekPlan } from "./class-state";
const c = { starts_at: "2026-11-19T10:00:00Z", ends_at: "2026-11-19T11:00:00Z", status: "scheduled" };
describe("Class lifecycle", () => {
 it("is pending before the start", () => expect(classState(c,new Date("2026-11-19T09:59:00Z"))).toBe("pending"));
 it("is live from start until end", () => expect(classState(c,new Date("2026-11-19T10:00:00Z"))).toBe("live"));
 it("is finished at the end", () => expect(classState(c,new Date("2026-11-19T11:00:00Z"))).toBe("finished"));
 it("never shows No voy in my classes", () => expect(isUpcomingEnrollment(c,{intent:"not_going",status:"declined"},new Date("2026-11-19T09:00:00Z"))).toBe(false));
 it("keeps Dudas in my classes", () => expect(isUpcomingEnrollment(c,{intent:"maybe",status:"declined"},new Date("2026-11-19T09:00:00Z"))).toBe(true));
});
describe("clase puntual", () => {
  const now = new Date("2026-12-10T10:00:00Z");
  const ok = { title: "Especial Navidad", start: new Date("2026-12-24T10:00:00Z"), durationMin: 60, capacity: 16, minAttendees: 3 };
  it("acepta una clase futura con datos válidos", () => expect(newClassError(ok, now)).toBeNull());
  it("exige nombre", () => expect(newClassError({ ...ok, title: "  " }, now)).toMatch(/nombre/));
  it("no permite crearla en el pasado", () => expect(newClassError({ ...ok, start: new Date("2026-12-09T10:00:00Z") }, now)).toMatch(/futuro/));
  it("el mínimo no supera el aforo", () => expect(newClassError({ ...ok, minAttendees: 20 }, now)).toMatch(/aforo/));
});
describe("vista previa de crear semana", () => {
  const t = (id: string, weekday: number, start_time: string, active = true) => ({ id, weekday, start_time, duration_min: 60, active });
  it("convierte la hora de Madrid en invierno y en verano", () => {
    expect(madridInstant("2026-12-14", "18:00:00").toISOString()).toBe("2026-12-14T17:00:00.000Z");
    expect(madridInstant("2026-07-06", "18:00").toISOString()).toBe("2026-07-06T16:00:00.000Z");
  });
  it("lista solo el horario activo, de lunes a domingo y por hora", () => {
    const plan = weekPlan([t("dom", 0, "10:00"), t("lun-tarde", 1, "18:00"), t("lun", 1, "07:00"), t("pausada", 2, "09:00", false)], "2026-12-14", [], []);
    expect(plan.map(r => r.template.id)).toEqual(["lun", "lun-tarde", "dom"]);
    expect(plan.map(r => r.day)).toEqual(["2026-12-14", "2026-12-14", "2026-12-20"]);
    expect(plan.every(r => r.state === "new")).toBe(true);
  });
  it("no repite una clase ya creada desde la misma plantilla y hora", () => {
    const existing = [{ template_id: "lun", starts_at: "2026-12-14T06:00:00+00:00" }, { template_id: "otra", starts_at: "2026-12-14T17:00:00+00:00" }, { template_id: null, starts_at: "2026-12-14T17:00:00+00:00" }];
    const plan = weekPlan([t("lun", 1, "07:00"), t("lun-tarde", 1, "18:00")], "2026-12-14", existing, []);
    expect(plan.map(r => r.state)).toEqual(["exists", "new"]);
  });
  it("no crea clases que caen en un cierre que bloquea clases", () => {
    const closures = [{ title: "Festivo", starts_at: "2026-12-15T00:00:00Z", ends_at: "2026-12-15T23:00:00Z", blocks_classes: true }, { title: "Quedada", starts_at: "2026-12-14T00:00:00Z", ends_at: "2026-12-14T23:00:00Z", blocks_classes: false }];
    const plan = weekPlan([t("lun", 1, "07:00"), t("mar", 2, "07:00")], "2026-12-14", [], closures);
    expect(plan.map(r => [r.state, r.closure])).toEqual([["new", null], ["closed", "Festivo"]]);
  });
  it("un cierre que termina justo al empezar la clase no la bloquea", () => {
    const plan = weekPlan([t("lun", 1, "07:00")], "2026-12-14", [], [{ title: "Obras", starts_at: "2026-12-14T00:00:00Z", ends_at: "2026-12-14T06:00:00Z", blocks_classes: true }]);
    expect(plan[0]?.state).toBe("new");
  });
});
describe("eliminar una clase", () => {
 const before = new Date("2026-11-19T09:00:00Z"), after = new Date("2026-11-19T12:00:00Z");
 it("an empty class needs no extra confirmation", () => {
  const r = deleteImpact(c, [{ status: "declined", intent: "not_going" }], before);
  expect(r.people).toBe(0); expect(r.needsAck).toBe(false); expect(r.suggestCancel).toBe(false); expect(r.lines).toHaveLength(1);
 });
 it("an upcoming class with people asks for confirmation, counts the waitlist and suggests cancelling", () => {
  const r = deleteImpact(c, [{ status: "booked", intent: "going" }, { status: "waitlist", intent: "going" }, { status: "booked", intent: "not_going" }], before);
  expect(r.people).toBe(2); expect(r.waiting).toBe(1); expect(r.needsAck).toBe(true); expect(r.notified).toBe(true); expect(r.suggestCancel).toBe(true);
  expect(r.lines.join(" ")).toMatch(/2 personas apuntadas \(1 en lista de espera\)/);
 });
 it("a finished class warns about the attendance history and tells nobody", () => {
  const r = deleteImpact(c, [{ status: "booked", intent: "going" }], after);
  expect(r.needsAck).toBe(true); expect(r.notified).toBe(false); expect(r.lines.join(" ")).toMatch(/historial/);
 });
 it("a cancelled class tells nobody again", () => expect(deleteImpact({ ...c, status: "cancelled" }, [{ status: "booked", intent: "going" }], before).notified).toBe(false));
});
