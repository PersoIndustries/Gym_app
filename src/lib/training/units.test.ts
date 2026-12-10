import { describe, expect, it } from "vitest";
import { draftFromMark, formatMark, formatTimeSeconds, isExerciseUnit, parseMarkInput, parseTimeToSeconds, unitSupportsPercentRm } from "./units";

describe("unidades de ejercicio", () => {
  it("reconoce las 7 unidades", () => {
    expect(isExerciseUnit("kg")).toBe(true);
    expect(isExerciseUnit("time")).toBe(true);
    expect(isExerciseUnit("foo")).toBe(false);
  });
  it("%RM solo en kg y lb", () => {
    expect(unitSupportsPercentRm("kg")).toBe(true);
    expect(unitSupportsPercentRm("lb")).toBe(true);
    expect(unitSupportsPercentRm("m")).toBe(false);
    expect(unitSupportsPercentRm("reps")).toBe(false);
  });
});

describe("tiempo", () => {
  it("formatea segundos", () => {
    expect(formatTimeSeconds(75)).toBe("1:15");
    expect(formatTimeSeconds(3661)).toBe("1:01:01");
  });
  it("parsea mm:ss y h:mm:ss", () => {
    expect(parseTimeToSeconds("1:15")).toBe(75);
    expect(parseTimeToSeconds("1:01:01")).toBe(3661);
    expect(parseTimeToSeconds("90")).toBe(90);
    expect(parseTimeToSeconds("1:60")).toBeNull();
    expect(parseTimeToSeconds("")).toBeNull();
  });
});

describe("marca", () => {
  it("parsea kilos y reps", () => {
    expect(parseMarkInput("82,5", "kg")).toBe(82.5);
    expect(parseMarkInput("20", "reps")).toBe(20);
    expect(parseMarkInput("", "kg")).toBeNull();
  });
  it("formatea con unidad", () => {
    expect(formatMark(100, "kg")).toBe("100 kg");
    expect(formatMark(20, "reps")).toBe("20");
    expect(formatMark(75, "time")).toBe("1:15");
  });
  it("draft redondo", () => {
    expect(draftFromMark(82.5, "kg")).toBe("82,5");
    expect(draftFromMark(75, "time")).toBe("1:15");
  });
});
