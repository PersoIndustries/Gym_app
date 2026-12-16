import { describe, expect, it } from "vitest";
import { attendancePct, occupancyPct, shouldPing, usageLevel, usagePct } from "./usage-metrics";

describe("platform usage rules", () => {
  it("warns from 80 % of the plan limit and marks full at the limit", () => {
    expect(usageLevel(79, 100)).toBe("ok");
    expect(usageLevel(80, 100)).toBe("warn");
    expect(usageLevel(99, 100)).toBe("warn");
    expect(usageLevel(100, 100)).toBe("full");
    expect(usageLevel(4, 5)).toBe("warn");
  });

  it("treats a missing limit as unlimited", () => {
    expect(usageLevel(9000, null)).toBe("unlimited");
    expect(usagePct(9000, null)).toBe(0);
  });

  it("caps the percentage at 100", () => {
    expect(usagePct(150, 100)).toBe(100);
    expect(usagePct(45, 100)).toBe(45);
  });

  it("computes occupancy and attendance only when there is something to divide by", () => {
    expect(occupancyPct(8, 16)).toBe(50);
    expect(occupancyPct(3, 0)).toBeNull();
    expect(attendancePct(43, 99)).toBe(43);
    expect(attendancePct(0, 0)).toBeNull();
  });

  it("registers activity at most about once every five minutes", () => {
    expect(shouldPing(1_000_000, 0)).toBe(true);
    expect(shouldPing(60_000, 0)).toBe(false);
    expect(shouldPing(4 * 60_000, 0)).toBe(false);
    expect(shouldPing(5 * 60_000, 0)).toBe(true);
  });
});
