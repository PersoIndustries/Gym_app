import { describe, expect, it } from "vitest";
import { announcementState, defaultUntil, lastVisibleDay, untilError, visibleAnnouncements } from "./announcements";

const now = new Date("2026-12-11T14:00:00Z"); // 15:00 en Madrid
describe("announcement visibility", () => {
  it("shows an announcement until the end of its last day, Madrid time", () => {
    const a = { hidden_at: null, visible_until: "2026-12-11T23:00:00Z" }; // medianoche del 12 en Madrid
    expect(announcementState(a, now)).toBe("visible");
    expect(lastVisibleDay(a.visible_until)).toBe("2026-12-11");
    expect(announcementState(a, new Date("2026-12-11T23:00:00Z"))).toBe("expired");
  });
  it("hides an announcement the admin hid even if its date has not passed", () => {
    expect(announcementState({ hidden_at: "2026-12-11T10:00:00Z", visible_until: "2026-12-20T23:00:00Z" }, now)).toBe("hidden");
  });
  it("lists only announcements that are neither hidden nor expired", () => {
    const list = [
      { id: "a", hidden_at: null, visible_until: "2026-12-15T23:00:00Z" },
      { id: "b", hidden_at: "2026-12-11T10:00:00Z", visible_until: "2026-12-15T23:00:00Z" },
      { id: "c", hidden_at: null, visible_until: "2026-12-10T23:00:00Z" },
    ];
    expect(visibleAnnouncements(list, now).map((a) => a.id)).toEqual(["a"]);
  });
  it("defaults to 7 days and accepts from today up to 60 days ahead", () => {
    expect(defaultUntil(now)).toBe("2026-12-18");
    expect(untilError("2026-12-11", now)).toBeNull();
    expect(untilError("2027-02-09", now)).toBeNull();
    expect(untilError("2026-12-10", now)).toMatch(/anterior a hoy/);
    expect(untilError("2027-02-10", now)).toMatch(/60 días/);
    expect(untilError("", now)).toMatch(/Elige/);
  });
});
