import { describe, expect, it } from "vitest";
import { clampWeek } from "./week";

describe("clampWeek", () => {
  it("preserves valid fantasy weeks", () => {
    expect(clampWeek(1, 18)).toBe(1);
    expect(clampWeek(17, 18)).toBe(17);
  });

  it("clamps malformed and out-of-range weeks", () => {
    expect(clampWeek(0, 18)).toBe(1);
    expect(clampWeek(-4, 18)).toBe(1);
    expect(clampWeek(25, 18)).toBe(18);
    expect(clampWeek(12.9, 18)).toBe(12);
    expect(clampWeek(null, 18)).toBe(1);
    expect(clampWeek(undefined, 18)).toBe(1);
    expect(clampWeek(Number.NaN, 18)).toBe(1);
  });

  it("normalizes invalid end bounds", () => {
    expect(clampWeek(5, Number.NaN)).toBe(1);
    expect(clampWeek(5, 0)).toBe(1);
  });
});
