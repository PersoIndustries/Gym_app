import { describe, expect, it } from "vitest";
import { socialPhotoFileName } from "./social";

describe("socialPhotoFileName", () => {
  it("incluye slug del título y un stamp único", () => {
    const a = socialPhotoFileName("WOD · Endurance", new Date("2026-12-14T21:05:30.123Z"));
    const b = socialPhotoFileName("WOD · Endurance", new Date("2026-12-14T21:05:30.456Z"));
    expect(a).toMatch(/^entreno-wod-endurance-\d{8}-\d{9}\.jpg$/);
    expect(a).not.toBe(b);
  });
  it("usa entreno si el título no da slug", () => {
    expect(socialPhotoFileName("!!!", new Date("2026-01-02T03:04:05.006Z"))).toMatch(/^entreno-entreno-/);
  });
});
