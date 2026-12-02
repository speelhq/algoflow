// Steps of 1.25 between 25 % and 200 %.
import { describe, expect, it } from "vitest";
import { zoomStep } from "./zoom";

describe("zoomStep", () => {
  it("multiplies or divides by 1.25 within 25 % and 200 %", () => {
    expect(zoomStep(1, 1)).toBe(1.25);
    expect(zoomStep(1, -1)).toBe(0.8);
    expect(zoomStep(1.8, 1)).toBe(2);
    expect(zoomStep(0.3, -1)).toBe(0.25);
  });
});
