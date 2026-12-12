import { describe, expect, it } from "vitest";
import { alpha } from "../../src/features/duo-compose";

describe("duo mask", () => {
  it("hides the background, keeps the person and softens the edge", () => {
    expect(alpha(0)).toBe(0);
    expect(alpha(0.35)).toBe(0);
    expect(alpha(1)).toBe(255);
    expect(alpha(0.525)).toBeGreaterThan(100);
    expect(alpha(0.525)).toBeLessThan(155);
  });
});
