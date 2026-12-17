import { describe, expect, it } from "vitest";
import { toEditorScroll } from "./scroll";

describe("toEditorScroll", () => {
  it("scrolls by the width that the editor lacks on the chart node's right", () => {
    expect(toEditorScroll(0, 700, { left: 300, right: 900 })).toBe(200);
  });

  it("stays where it is while the editor has room", () => {
    expect(toEditorScroll(50, 700, { left: 300, right: 600 })).toBe(50);
  });

  it("scrolls the chart node's left edge to the canvas's left edge where the two don't fit", () => {
    expect(toEditorScroll(0, 700, { left: 100, right: 900 })).toBe(100);
  });

  it("scrolls back to the chart node's left edge where the learner scrolled past it", () => {
    expect(toEditorScroll(250, 700, { left: 100, right: 900 })).toBe(100);
  });
});
