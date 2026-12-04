import { describe, expect, it } from "vitest";
import { computeMrr, monthlyCents } from "./platform";
import { duplicateTask, sortTasks } from "./tasks";
import type { RoadmapItem } from "@/lib/domain/types";

describe("platform metrics", () => {
  it("MRR only counts active boxes", () => {
    expect(
      computeMrr([
        { status: "active", monthly_cents: 2500 },
        { status: "trial", monthly_cents: 1000 },
        { status: "active", monthly_cents: 5000 },
        { status: "paused", monthly_cents: 1000 },
      ]),
    ).toBe(7500);
  });

  it("monthly cents applies plan, billing and discount", () => {
    expect(monthlyCents({ plan_id: "pro", billing: "month", discount_pct: 0, discount_until: null })).toBe(2500);
    expect(monthlyCents({ plan_id: "pro", billing: "month", discount_pct: 20, discount_until: "2099-01-01" })).toBe(2000);
    expect(monthlyCents({ plan_id: "starter", billing: "year", discount_pct: 0, discount_until: null })).toBe(Math.round(10000 / 12));
  });
});

describe("tasks", () => {
  const base = (id: string, priority: NonNullable<RoadmapItem["priority"]>, sort_order: number): RoadmapItem => ({
    id,
    title: id,
    description: "",
    status: "done",
    sort_order,
    priority,
  });
  it("urgent tasks sort first", () => {
    expect(sortTasks([base("a", "low", 1), base("b", "urgent", 2), base("c", "high", 3)]).map((t) => t.id)).toEqual(["b", "c", "a"]);
  });
  it("a copy goes back to pending at the end", () => {
    const all = [base("a", "high", 1), base("b", "low", 7)];
    const c = duplicateTask(all[0]!, all, "new");
    expect([c.status, c.sort_order, c.priority, c.title]).toEqual(["pending", 8, "high", "a (copia)"]);
  });
});
