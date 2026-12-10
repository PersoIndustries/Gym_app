import { describe, expect, it } from "vitest";
import { attendanceOutcome, countsTowardLimit, madridMonth, monthUsed, type UsageRow } from "./usage";
import { canAccessClass, mergePlans } from "./membership";
import { parsePlanValues } from "./plan-values";
import type { GymClass, MembershipPlan } from "@/lib/domain/types";

const row = (id: string, starts_at: string, x: Partial<UsageRow> = {}): UsageRow => ({ class_id: id, title: "WOD", starts_at, class_status: "scheduled", status: "booked", intent: "going", attended: null, ...x });
const plan: MembershipPlan = { id: "p", tenant_id: "t", name: "16 al mes", price_cents: 0, allowed_weekdays: [0, 1, 2, 3, 4, 5, 6], allowed_activity_type_ids: [], weekly_class_limit: null, monthly_class_limit: 16 };
const cls: GymClass = { id: "c", tenant_id: "t", activity_type_id: "wod", title: "WOD", coach: "x", starts_at: "2026-12-15T09:00:00", ends_at: "2026-12-15T10:00:00", capacity: 10, booked: 0 };

describe("tope mensual de clases", () => {
  it("una cuota de 16 permite la clase 16 y bloquea la 17", () => {
    expect(canAccessClass(plan, cls, 0, 0, 15).allowed).toBe(true);
    const r = canAccessClass(plan, cls, 0, 0, 16);
    expect(r).toEqual({ allowed: false, reason: "Has alcanzado el límite mensual de clases" });
  });
  it("sin tope mensual no bloquea", () => expect(canAccessClass({ ...plan, monthly_class_limit: null }, cls, 0, 0, 99).allowed).toBe(true));
  it("el mes es natural y en hora de Madrid", () => {
    expect(madridMonth("2026-11-30T23:30:00Z")).toBe("2026-12");
    expect(madridMonth("2026-12-31T22:59:00Z")).toBe("2026-12");
    expect(madridMonth("2026-12-31T23:00:00Z")).toBe("2027-01");
  });
  it("cuentan reserva, lista de espera y falta; no cuentan No voy ni clase cancelada", () => {
    expect(countsTowardLimit(row("a", ""))).toBe(true);
    expect(countsTowardLimit(row("a", "", { status: "waitlist" }))).toBe(true);
    expect(countsTowardLimit(row("a", "", { attended: false }))).toBe(true);
    expect(countsTowardLimit(row("a", "", { status: "declined", intent: "not_going" }))).toBe(false);
    expect(countsTowardLimit(row("a", "", { status: "declined", intent: "maybe" }))).toBe(false);
    expect(countsTowardLimit(row("a", "", { class_status: "cancelled" }))).toBe(false);
  });
  it("suma solo el mes pedido y descuenta la clase que se reserva", () => {
    const rows = [row("a", "2026-12-01T09:00:00Z"), row("b", "2026-12-20T09:00:00Z", { attended: false }), row("c", "2027-01-02T09:00:00Z"), row("d", "2026-12-05T09:00:00Z", { class_status: "cancelled" })];
    expect(monthUsed(rows, "2026-12")).toBe(2);
    expect(monthUsed(rows, "2026-12", "a")).toBe(1);
    expect(monthUsed(rows, "2027-01")).toBe(1);
  });
  it("varias cuotas suman sus topes; una sin tope lo quita", () => {
    expect(mergePlans([plan, { ...plan, id: "q", monthly_class_limit: 8 }])?.monthly_class_limit).toBe(24);
    expect(mergePlans([plan, { ...plan, id: "q", monthly_class_limit: null }])?.monthly_class_limit).toBeNull();
  });
  it("el formulario acepta 16, vacío y rechaza decimales", () => {
    expect(parsePlanValues("0", "", "", "16").monthly_class_limit).toBe(16);
    expect(parsePlanValues("0", "", "").monthly_class_limit).toBeNull();
    expect(() => parsePlanValues("0", "", "", "1.5")).toThrow();
  });
});

describe("historial del socio", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  it("clasifica cada clase", () => {
    expect(attendanceOutcome(row("a", "2026-12-01T09:00:00Z", { attended: true }), now)).toBe("attended");
    expect(attendanceOutcome(row("a", "2026-12-01T09:00:00Z", { attended: false }), now)).toBe("missed");
    expect(attendanceOutcome(row("a", "2026-12-01T09:00:00Z"), now)).toBe("unmarked");
    expect(attendanceOutcome(row("a", "2026-12-20T09:00:00Z"), now)).toBe("upcoming");
    expect(attendanceOutcome(row("a", "2026-12-20T09:00:00Z", { status: "waitlist" }), now)).toBe("waitlist");
    expect(attendanceOutcome(row("a", "2026-12-01T09:00:00Z", { status: "declined", intent: "not_going" }), now)).toBe("declined");
    expect(attendanceOutcome(row("a", "2026-12-01T09:00:00Z", { class_status: "cancelled", attended: true }), now)).toBe("cancelled");
  });
});
