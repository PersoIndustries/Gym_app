import { describe, expect, it } from "vitest";
import { classState, isUpcomingEnrollment } from "./class-state";
const c = { starts_at: "2026-11-19T10:00:00Z", ends_at: "2026-11-19T11:00:00Z", status: "scheduled" };
describe("Class lifecycle", () => {
 it("is pending before the start", () => expect(classState(c,new Date("2026-11-19T09:59:00Z"))).toBe("pending"));
 it("is live from start until end", () => expect(classState(c,new Date("2026-11-19T10:00:00Z"))).toBe("live"));
 it("is finished at the end", () => expect(classState(c,new Date("2026-11-19T11:00:00Z"))).toBe("finished"));
 it("never shows No voy in my classes", () => expect(isUpcomingEnrollment(c,{intent:"not_going",status:"declined"},new Date("2026-11-19T09:00:00Z"))).toBe(false));
 it("keeps Dudas in my classes", () => expect(isUpcomingEnrollment(c,{intent:"maybe",status:"declined"},new Date("2026-11-19T09:00:00Z"))).toBe(true));
});
import { newClassError } from "./class-state";
describe("clase puntual", () => {
  const now = new Date("2026-12-10T10:00:00Z");
  const ok = { title: "Especial Navidad", start: new Date("2026-12-24T10:00:00Z"), durationMin: 60, capacity: 16, minAttendees: 3 };
  it("acepta una clase futura con datos válidos", () => expect(newClassError(ok, now)).toBeNull());
  it("exige nombre", () => expect(newClassError({ ...ok, title: "  " }, now)).toMatch(/nombre/));
  it("no permite crearla en el pasado", () => expect(newClassError({ ...ok, start: new Date("2026-12-09T10:00:00Z") }, now)).toMatch(/futuro/));
  it("el mínimo no supera el aforo", () => expect(newClassError({ ...ok, minAttendees: 20 }, now)).toMatch(/aforo/));
});
