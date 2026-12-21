import { describe, expect, it } from "vitest";
import { isTouchDrag, toEditorScroll, toNearestScroll, toSpanWithRoom } from "./scroll";

describe("isTouchDrag", () => {
  it("is a press outside reported with a touch's own event, as Base UI reports a touch that moves", () => {
    expect(isTouchDrag({ reason: "outside-press", event: new Event("touchmove") })).toBe(true);
    expect(isTouchDrag({ reason: "outside-press", event: new Event("touchend") })).toBe(true);
  });

  it("is no tap, which Base UI reports with its mousedown, and no other reason", () => {
    expect(isTouchDrag({ reason: "outside-press", event: new Event("mousedown") })).toBe(false);
    expect(isTouchDrag({ reason: "outside-press", event: new Event("click") })).toBe(false);
    expect(isTouchDrag({ reason: "escape-key", event: new Event("touchend") })).toBe(false);
  });
});

describe("toEditorScroll", () => {
  it("scrolls by the width that the editor lacks on the chart node's right", () => {
    expect(toEditorScroll(0, 700, { start: 300, end: 900 })).toBe(200);
  });

  it("stays where it is while the editor has room", () => {
    expect(toEditorScroll(50, 700, { start: 300, end: 600 })).toBe(50);
  });

  it("stays where it is after the learner scrolled the chart node's left edge out", () => {
    expect(toEditorScroll(400, 700, { start: 300, end: 600 })).toBe(400);
  });

  it("scrolls the chart node's left edge to the canvas's left edge where the two don't fit", () => {
    expect(toEditorScroll(0, 700, { start: 100, end: 900 })).toBe(100);
  });

  it("scrolls back to the chart node's left edge where the learner scrolled past it", () => {
    expect(toEditorScroll(250, 700, { start: 100, end: 900 })).toBe(100);
  });
});

describe("toNearestScroll", () => {
  it("scrolls by the least distance that shows the span's end", () => {
    expect(toNearestScroll(0, 700, { start: 300, end: 900 })).toBe(200);
  });

  it("stays where it is while the span shows", () => {
    expect(toNearestScroll(50, 700, { start: 300, end: 600 })).toBe(50);
  });

  it("scrolls back to the span's start where the learner scrolled past it", () => {
    expect(toNearestScroll(400, 700, { start: 300, end: 600 })).toBe(300);
  });

  it("scrolls to the span's start where the span is longer than the view", () => {
    expect(toNearestScroll(0, 700, { start: 100, end: 900 })).toBe(100);
    expect(toNearestScroll(250, 700, { start: 100, end: 900 })).toBe(100);
  });
});

describe("toSpanWithRoom", () => {
  it("adds the room on each side where the view holds it", () => {
    expect(toSpanWithRoom({ start: 500, end: 540 }, 88, 400)).toEqual({ start: 412, end: 628 });
  });

  it("adds as much room as the view holds, the same on either side", () => {
    expect(toSpanWithRoom({ start: 500, end: 540 }, 88, 140)).toEqual({ start: 450, end: 590 });
  });

  it("adds none to a span longer than the view", () => {
    expect(toSpanWithRoom({ start: 500, end: 700 }, 88, 140)).toEqual({ start: 500, end: 700 });
  });
});
