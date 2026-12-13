import { describe, expect, it } from "vitest";
import { announcementError, classNoticeError, cleanClassNotice, CLASS_NOTICE_TEMPLATES, badgeLabel, inInbox, isNoticeOn, isPlatformNotice, isStaffNotice, NOTICE_GROUPS, noticeAge, noticeRoute, noticeTone, setNotice, unreadNotices } from "./notifications";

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
  it("lets people mute gym announcements", () => {
    expect(isNoticeOn(setNotice([], "announcement", false), "announcement")).toBe(false);
  });
  it("rejects announcements with a title or message outside the allowed length", () => {
    expect(announcementError("Ok", "Mañana cerramos a las 14:00")).toMatch(/título/);
    expect(announcementError("Cierre", "Hola")).toMatch(/mensaje/);
    expect(announcementError("Cierre", "x".repeat(241))).toMatch(/mensaje/);
    expect(announcementError("  Cierre por festivo  ", "Mañana cerramos a las 14:00")).toBeNull();
  });
});

describe("notice inbox (bell)", () => {
  const id = "3f2b8c1e-5a4d-4e6f-9a7b-1c2d3e4f5a6b";
  it("opens the class or event a notice is about", () => {
    expect(noticeRoute(`/class/${id}`)).toEqual({ to: "/class/$classId", params: { classId: id } });
    expect(noticeRoute(`/events/${id}`)).toEqual({ to: "/events/$eventId", params: { eventId: id } });
    expect(noticeRoute("/platform/events")).toEqual({ to: "/platform/events" });
    expect(noticeRoute("/calendar")).toEqual({ to: "/calendar" });
  });
  it("never leaves the app from a notice", () => {
    expect(noticeRoute("https://evil.example/class")).toEqual({ to: "/dashboard" });
    expect(noticeRoute("//evil.example")).toEqual({ to: "/dashboard" });
    expect(noticeRoute("/class/../admin")).toEqual({ to: "/dashboard" });
  });
  it("counts only unread notices and caps the badge", () => {
    expect(unreadNotices([{ read_at: null }, { read_at: "2026-12-10T10:00:00Z" }, { read_at: null }])).toBe(2);
    expect(badgeLabel(0)).toBeNull();
    expect(badgeLabel(3)).toBe("3");
    expect(badgeLabel(12)).toBe("9+");
  });
  it("says how long ago a notice arrived", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    expect(noticeAge("2026-12-10T11:59:40Z", now)).toBe("ahora");
    expect(noticeAge("2026-12-10T11:15:00Z", now)).toBe("hace 45 min");
    expect(noticeAge("2026-12-10T09:00:00Z", now)).toBe("hace 3 h");
    expect(noticeAge("2026-12-09T10:00:00Z", now)).toBe("ayer");
    expect(noticeAge("2026-12-06T10:00:00Z", now)).toBe("hace 4 días");
  });
  it("offers the last-minute dropout notice only to people who teach", () => {
    const g = NOTICE_GROUPS.find((x) => x.items.some((i) => i.kind === "late_dropout"));
    expect(g?.staff).toBe(true);
  });
  it("shows only the last 7 days in the bell", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    expect(inInbox("2026-12-04T12:00:00Z", now)).toBe(true);
    expect(inInbox("2026-12-03T11:59:00Z", now)).toBe(false);
  });
  it("opens the photo finish from the end-of-class notice and lets people mute it", () => {
    expect(noticeRoute(`/class/${id}#foto`)).toEqual({ to: "/class/$classId", params: { classId: id }, hash: "foto" });
    expect(noticeRoute(`/class/${id}#admin`)).toEqual({ to: "/dashboard" });
    expect(NOTICE_GROUPS.flatMap((g) => g.items.map((i) => i.kind))).toContain("class_done");
  });
  it("colours bad news, good news and gym messages differently", () => {
    expect(noticeTone("class_cancelled")).toBe("danger");
    expect(noticeTone("late_dropout")).toBe("danger");
    expect(noticeTone("waitlist_promoted")).toBe("success");
    expect(noticeTone("class_done")).toBe("success");
    expect(noticeTone("announcement")).toBe("announce");
    expect(noticeTone("class_reminder")).toBe("info");
  });
  it("accepts class notices of 5 to 200 characters after collapsing spaces", () => {
    expect(classNoticeError("Hola")).toMatch(/entre 5 y 200/);
    expect(classNoticeError("  a    b  ")).toMatch(/entre 5 y 200/);
    expect(classNoticeError("x".repeat(201))).toMatch(/entre 5 y 200/);
    expect(classNoticeError("x".repeat(200))).toBeNull();
    expect(cleanClassNotice("  Hoy   en\nsala 2 ")).toBe("Hoy en sala 2");
    expect(noticeTone("class_notice")).toBe("warning");
    expect(NOTICE_GROUPS.flatMap((g) => g.items.map((i) => i.kind))).toContain("class_notice");
  });
  it("templates are only a start: the teacher must still complete them or they stay valid text", () => {
    for (const t of CLASS_NOTICE_TEMPLATES) expect(t.text.length).toBeLessThan(200);
  });
  it("sends join requests to the members screen, only offered to staff, and welcomes as good news", () => {
    expect(noticeRoute("/admin/members")).toEqual({ to: "/admin/members" });
    expect(noticeRoute("/admin/plans")).toEqual({ to: "/dashboard" });
    expect(NOTICE_GROUPS.find((g) => g.items.some((i) => i.kind === "join_request"))?.staff).toBe(true);
    expect(NOTICE_GROUPS.find((g) => g.items.some((i) => i.kind === "join_approved"))?.staff).toBeUndefined();
    expect(noticeTone("join_approved")).toBe("success");
    expect(noticeTone("join_request")).toBe("announce");
  });
  it("marks coach, admin and platform notices as gestión in the bell", () => {
    expect(isStaffNotice("late_dropout")).toBe(true);
    expect(isStaffNotice("join_request")).toBe(true);
    expect(isStaffNotice("event_proposal")).toBe(true);
    expect(isStaffNotice("announcement")).toBe(false);
    expect(isStaffNotice("event_new")).toBe(false);
    expect(isStaffNotice("class_reminder")).toBe(false);
    expect(noticeTone("event_proposal")).toBe("announce");
    expect(isPlatformNotice("event_proposal")).toBe(true);
    expect(isPlatformNotice("join_request")).toBe(false);
    expect(isPlatformNotice("late_dropout")).toBe(false);
  });
});
