import { describe, expect, it } from "vitest";
import { conflicts } from "./rooms";
const c = (id: string, s: string, e: string, extra: object = {}) => ({ id, starts_at: `2026-11-30T${s}:00Z`, ends_at: `2026-11-30T${e}:00Z`, status: "scheduled", ...extra });
describe("Calendario de salas", () => {
  it("marca dos clases a la vez en la misma sala", () => { expect([...conflicts([c("a","09:00","10:00",{facility_id:"r1"}), c("b","09:30","10:30",{facility_id:"r1"})]).room]).toEqual(["a","b"]); });
  it("no marca clases seguidas ni en salas distintas", () => { const r = conflicts([c("a","09:00","10:00",{facility_id:"r1"}), c("b","10:00","11:00",{facility_id:"r1"}), c("x","09:00","10:00",{facility_id:"r2"})]); expect(r.room.size).toBe(0); });
  it("marca al mismo profesor en dos clases simultáneas", () => { expect(conflicts([c("a","09:00","10:00",{coach_id:"p"}), c("b","09:00","10:00",{coach_id:"p"})]).coach.size).toBe(2); });
  it("ignora clases canceladas", () => { expect(conflicts([c("a","09:00","10:00",{facility_id:"r1"}), c("b","09:00","10:00",{facility_id:"r1",status:"cancelled"})]).room.size).toBe(0); });
});
