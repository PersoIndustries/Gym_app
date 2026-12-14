import { describe, expect, it } from "vitest";
import { canSubmitFeedback, feedbackFormError } from "./feedback";

describe("feedbackFormError", () => {
  it("exige título, detalle y tipo", () => {
    expect(feedbackFormError("", "detalle", "idea")).toBe("Título no válido");
    expect(feedbackFormError("Título", "  ", "bug")).toBe("Describe la idea o el fallo");
    expect(feedbackFormError("Título", "detalle", "other")).toBe("Tipo no válido");
    expect(feedbackFormError("Mejor UI", "Quiero dark mode", "idea")).toBeNull();
  });
  it("limita longitudes", () => {
    expect(feedbackFormError("a".repeat(81), "ok", "idea")).toBe("Título no válido");
    expect(feedbackFormError("ok", "b".repeat(2001), "bug")).toBe("Describe la idea o el fallo");
  });
});

describe("canSubmitFeedback", () => {
  it("permite miembro activo o staff de plataforma", () => {
    expect(canSubmitFeedback({ authenticated: true, isPlatformStaff: false, isActiveMember: true })).toBe(true);
    expect(canSubmitFeedback({ authenticated: true, isPlatformStaff: true, isActiveMember: false })).toBe(true);
    expect(canSubmitFeedback({ authenticated: true, isPlatformStaff: false, isActiveMember: false })).toBe(false);
    expect(canSubmitFeedback({ authenticated: false, isPlatformStaff: true, isActiveMember: true })).toBe(false);
  });
});
