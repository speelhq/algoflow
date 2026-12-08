// The lines of `Variables` that a step highlights (`pages.md`, Result tab): the innermost line that
// shows each place the step read or wrote, blue for a read and orange for a write.
import { describe, expect, it } from "vitest";
import { toValue } from "@/lang/data";
import type { Data, Heap, HeapId, Name, Value } from "@/lang/types";
import type { Event, Ref } from "@/runtime/types";
import { highlightLines, toTouchedRefs } from "./highlight";
import { placeKey, variableLines, type Place } from "./variableLines";

/** The variables of `data` on one heap, as a frame holds them. */
function createFrame(data: Record<Name, Data>): { vars: Map<Name, Value>; heap: Heap } {
  const heap: Heap = new Map();
  const vars = new Map(Object.entries(data).map(([name, each]) => [name, toValue(each, heap)]));
  return { vars, heap };
}

/** The heap entry of variable `name`'s list or dict. */
function getRef(vars: ReadonlyMap<Name, Value>, name: Name): HeapId {
  const value = vars.get(name);
  if (value?.t !== "list" && value?.t !== "dict") throw new Error(`${name} holds no list`);
  return value.ref;
}

const read = (...refs: Ref[]): Event => ({ type: "read", nodeId: "n", refs });
const write = (ref: Ref): Event => ({ type: "write", nodeId: "n", ref, value: { t: "int", v: 0 } });

/** The highlighted lines of `data` with the lines at `open` opened, by their place. */
function toHighlights(
  data: Record<Name, Data>,
  open: readonly Place[],
  events: (vars: ReadonlyMap<Name, Value>, heap: Heap) => Event[],
): Record<string, string> {
  const { vars, heap } = createFrame(data);
  const keys = new Set(open.map(placeKey));
  const lines = variableLines(Object.keys(data), vars, heap, (place) => keys.has(placeKey(place)));
  return Object.fromEntries(highlightLines(lines, heap, events(vars, heap)));
}

describe("toTouchedRefs", () => {
  it("gives each place once, orange when the step both reads and writes it", () => {
    const a = { heap: 1, index: 0 };
    const b = { heap: 1, index: 1 };
    expect(toTouchedRefs([read(b, a), write(a), write(b), read({ heap: 1, index: 2 })])).toEqual([
      { ref: b, highlight: "write" },
      { ref: a, highlight: "write" },
      { ref: { heap: 1, index: 2 }, highlight: "read" },
    ]);
  });
});

describe("highlightLines", () => {
  const data = { nums: [3, 1, 2], j: 0 };
  const compare = (vars: ReadonlyMap<Name, Value>) => [
    read({ heap: getRef(vars, "nums"), index: 0 }, { heap: getRef(vars, "nums"), index: 1 }),
  ];

  it("lights both items' lines blue while the list's row is open", () => {
    expect(toHighlights(data, [["nums"]], compare)).toEqual({
      [placeKey(["nums", 0])]: "read",
      [placeKey(["nums", 1])]: "read",
    });
  });

  it("lights the list's row while it is closed", () => {
    expect(toHighlights(data, [], compare)).toEqual({ [placeKey(["nums"])]: "read" });
  });

  it("lights a set item's line, and an assigned variable's row, orange", () => {
    expect(
      toHighlights(data, [["nums"]], (vars) => [
        write({ heap: getRef(vars, "nums"), index: 2 }),
        write({ var: "j" }),
      ]),
    ).toEqual({ [placeKey(["nums", 2])]: "write", [placeKey(["j"])]: "write" });
  });

  it("lights the closest open line around an item of a closed list inside a list", () => {
    const grid = { grid: [[1, 2], [3]] };
    const touch = (vars: ReadonlyMap<Name, Value>, heap: Heap): Event[] => {
      const outer = heap.get(getRef(vars, "grid"));
      const first = outer?.type === "list" ? outer.items[0] : undefined;
      if (first?.t !== "list") throw new Error("grid[0] is no list");
      return [read({ heap: first.ref, index: 1 })];
    };
    expect(toHighlights(grid, [], touch)).toEqual({ [placeKey(["grid"])]: "read" });
    expect(toHighlights(grid, [["grid"]], touch)).toEqual({ [placeKey(["grid", 0])]: "read" });
    expect(toHighlights(grid, [["grid"], ["grid", 0]], touch)).toEqual({
      [placeKey(["grid", 0, 1])]: "read",
    });
  });

  it("lights a closed range that holds the item", () => {
    const nums = Array.from({ length: 150 }, (_, i) => i);
    const touch = (vars: ReadonlyMap<Name, Value>) => [
      write({ heap: getRef(vars, "nums"), index: 120 }),
    ];
    expect(toHighlights({ nums }, [["nums"]], touch)).toEqual({
      [placeKey(["nums", { first: 100, size: 100 }])]: "write",
    });
    expect(toHighlights({ nums }, [["nums"], ["nums", { first: 100, size: 100 }]], touch)).toEqual({
      [placeKey(["nums", 120])]: "write",
    });
  });

  it("lights each way down to a list that two variables hold", () => {
    const heap: Heap = new Map([
      [1, { type: "list", items: [{ t: "int", v: 1 }] }],
      [2, { type: "list", items: [{ t: "list", ref: 1 }] }],
    ]);
    const vars = new Map<Name, Value>([
      ["row", { t: "list", ref: 1 }],
      ["grid", { t: "list", ref: 2 }],
    ]);
    const keys = new Set([placeKey(["row"])]);
    const lines = variableLines(["row", "grid"], vars, heap, (place) => keys.has(placeKey(place)));
    expect(Object.fromEntries(highlightLines(lines, heap, [read({ heap: 1, index: 0 })]))).toEqual({
      [placeKey(["row", 0])]: "read",
      [placeKey(["grid"])]: "read",
    });
  });

  it("lights a dict's entry by its key", () => {
    const touch = (vars: ReadonlyMap<Name, Value>) => [
      read({ heap: getRef(vars, "d"), key: "s:b" }),
    ];
    expect(toHighlights({ d: { a: 1, b: 2 } }, [["d"]], touch)).toEqual({
      [placeKey(["d", { key: "s:b" }])]: "read",
    });
  });
});
