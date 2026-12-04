// The connector that takes a drop: the nearest within reach that accepts it.
import { describe, expect, it } from "vitest";
import type { CollisionDetection } from "@dnd-kit/core";
import { DROP_REACH_PX, nearestConnector } from "./drag";

type Args = Parameters<CollisionDetection>[0];

/** The id of the connector that takes a drop with the pointer at `pointer`. */
function target(
  connectors: { id: string; x: number; y: number; refuses?: boolean }[],
  pointer: { x: number; y: number },
): string | undefined {
  const containers = connectors.map(({ id, refuses }) => ({ id, data: { current: { refuses } } }));
  const rects = new Map(
    connectors.map(({ id, x, y }) => [id, { left: x - 12, top: y - 12, width: 24, height: 24 }]),
  );
  const args = {
    droppableContainers: containers,
    droppableRects: rects,
    pointerCoordinates: pointer,
  } as unknown as Args;
  return nearestConnector(args)[0]?.id as string | undefined;
}

describe("nearestConnector (chart.md, Dragging)", () => {
  it("takes the nearest connector within reach, outside its circle too", () => {
    const connectors = [
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 0, y: 60 },
    ];
    expect(target(connectors, { x: 16, y: 0 })).toBe("a");
    expect(target(connectors, { x: 0, y: 40 })).toBe("b");
    expect(target(connectors, { x: DROP_REACH_PX, y: 0 })).toBe("a");
    expect(target(connectors, { x: DROP_REACH_PX + 1, y: 0 })).toBeUndefined();
  });

  it("takes a connector that accepts before a nearer one that refuses, and one that refuses alone", () => {
    const connectors = [
      { id: "near", x: 0, y: 0, refuses: true },
      { id: "far", x: 0, y: 40 },
    ];
    expect(target(connectors, { x: 0, y: 14 })).toBe("far");
    expect(target(connectors, { x: 0, y: -10 })).toBe("near");
  });

  it("takes nothing without a pointer", () => {
    expect(target([{ id: "a", x: 0, y: 0 }], undefined as never)).toBeUndefined();
  });
});
