import { describe, expect, it } from "vitest";
import { isNoticeOn, NOTICE_GROUPS, setNotice } from "./notifications";

describe("notification preferences", () => {
  it("has every notice on by default, including the class reminder and the Sunday summary", () => {
    for (const g of NOTICE_GROUPS) for (const i of g.items) expect(isNoticeOn([], i.kind)).toBe(true);
  });
  it("turns one notice off without touching the others, and back on", () => {
    const off = setNotice([], "weekly_digest", false);
    expect(isNoticeOn(off, "weekly_digest")).toBe(false);
    expect(isNoticeOn(off, "class_reminder")).toBe(true);
    expect(setNotice(off, "weekly_digest", true)).toEqual([]);
  });
  it("does not offer a membership renewal notice", () => {
    expect(NOTICE_GROUPS.flatMap((g) => g.items.map((i) => i.kind as string))).not.toContain("membership_renewal");
  });
});
