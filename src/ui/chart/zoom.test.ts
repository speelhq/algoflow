// Steps of 1.25 between 25 % and 200 %, for a click and for a wheel's notch.
import { describe, expect, it } from "vitest";
import { wheelScale, zoomStep } from "./zoom";

describe("zoomStep", () => {
  it("multiplies or divides by 1.25 within 25 % and 200 %", () => {
    expect(zoomStep(1, 1)).toBe(1.25);
    expect(zoomStep(1, -1)).toBe(0.8);
    expect(zoomStep(1.8, 1)).toBe(2);
    expect(zoomStep(0.3, -1)).toBe(0.25);
  });
});

describe("wheelScale", () => {
  it("zooms in by one step for a notch turned away and out by one step for a notch turned back", () => {
    expect(wheelScale(1, { deltaY: -100, deltaMode: 0 })).toBe(1.25);
    expect(wheelScale(1, { deltaY: 100, deltaMode: 0 })).toBe(0.8);
  });

  it("zooms a pinch's small deltas by a part of a step", () => {
    expect(wheelScale(1, { deltaY: -50, deltaMode: 0 })).toBeCloseTo(Math.sqrt(1.25));
  });

  it("reads a delta in lines as 40 px each", () => {
    expect(wheelScale(1, { deltaY: -2.5, deltaMode: 1 })).toBe(1.25);
  });

  it("stays within 25 % and 200 %", () => {
    expect(wheelScale(1.9, { deltaY: -100, deltaMode: 0 })).toBe(2);
    expect(wheelScale(0.3, { deltaY: 100, deltaMode: 0 })).toBe(0.25);
  });
});
