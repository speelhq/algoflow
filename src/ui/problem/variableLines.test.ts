import { describe, expect, it } from "vitest";
import { toValue } from "@/lang/data";
import type { Data, Heap, HeapId, Name, Value } from "@/lang/types";
import type { Event } from "@/runtime/types";
import { joinSpans } from "@/ui/chart/text";
import { toTouches, variableLines, type VariableLine } from "./variableLines";

/** A frame's variables from `Data`, on one heap. */
function frame(vars: Record<Name, Data>): { vars: Map<Name, Value>; heap: Heap } {
  const heap: Heap = new Map();
  const values = new Map(Object.entries(vars).map(([name, data]) => [name, toValue(data, heap)]));
  return { vars: values, heap };
}

/** A line as the learner reads it, indented two spaces for each opened row around it. */
function read(line: VariableLine): string {
  const label = line.label ?? "";
  const toggle = line.opens ? (line.open ? "▾ " : "▸ ") : "";
  return `${"  ".repeat(line.depth)}${toggle}${label}${joinSpans(line.spans)}${line.close}`;
}

/** A step that touched no place. */
const NONE = toTouches([]);

/** The list or dict that a variable of `vars` holds; throws for any other value. */
function getHeapId(vars: ReadonlyMap<Name, Value>, name: Name): HeapId {
  const value = vars.get(name);
  if (value?.t !== "list" && value?.t !== "dict") throw new Error(`${name} holds no list or dict`);
  return value.ref;
}

/** The list that the item at `index` of the list `list` holds; throws for any other value. */
function getItemList(heap: Heap, list: HeapId, index: number): HeapId {
  const entry = heap.get(list);
  const item = entry?.type === "list" ? entry.items[index] : undefined;
  if (item?.t !== "list") throw new Error(`no list at ${index}`);
  return item.ref;
}

/** A `read` of the items of `list` at `indexes`, as an expression's evaluation emits it. */
const readItems = (list: HeapId, ...indexes: number[]): Event => ({
  type: "read",
  nodeId: "nodeId000001",
  refs: indexes.map((index) => ({ heap: list, index })),
});

/** A `write` of the item of `list` at `index`. */
const writeItem = (list: HeapId, index: number): Event => ({
  type: "write",
  nodeId: "nodeId000002",
  ref: { heap: list, index },
  value: { t: "int", v: 0 },
});

/** The path that `variableLines` gives the line at `segments` of `main`. */
const pathAt = (...segments: Array<number | string | [number, number]>) =>
  JSON.stringify(["main", ...segments]);

describe("variableLines", () => {
  it("writes each variable on one row as an assignment writes it", () => {
    const { vars, heap } = frame({ n: 15, s: "a b", nums: [3, 1, 2] });
    const lines = variableLines(vars, heap, "main", new Set(), NONE);
    expect(lines.map(read)).toEqual(["n ← 15", 's ← "a b"', "▸ nums ← [3, 1, 2]"]);
    expect(lines[0]?.spans[0]).toEqual({ text: "n", variable: true });
  });

  it("keeps the closing mark of a list, a dict, or a text apart from the rest of its line", () => {
    const { vars, heap } = frame({ nums: [3, 1], ages: { ann: 31 }, s: "ab", n: 15, ok: true });
    const lines = variableLines(vars, heap, "main", new Set([pathAt("nums")]), NONE);
    expect(lines.map((line) => [joinSpans(line.spans), line.close])).toEqual([
      ["nums ← [3, 1", "]"],
      ["3", ""],
      ["1", ""],
      ['ages ← {"ann": 31', "}"],
      ['s ← "ab', '"'],
      ["n ← 15", ""],
      ["ok ← True", ""],
    ]);
  });

  it("writes a list of more than six items whole, on its row and on an item's line", () => {
    const { vars, heap } = frame({ grid: [[4, 9, 2, 7, 1, 8, 3]] });
    expect(variableLines(vars, heap, "main", new Set([pathAt("grid")]), NONE).map(read)).toEqual([
      "▾ grid ← [[4, 9, 2, 7, 1, 8, 3]]",
      "  ▸ 0: [4, 9, 2, 7, 1, 8, 3]",
    ]);
  });

  it("opens a list's items under its row as index: value", () => {
    const { vars, heap } = frame({ nums: [3, 1, 2], n: 3 });
    const lines = variableLines(vars, heap, "main", new Set([pathAt("nums")]), NONE);
    expect(lines.map(read)).toEqual(["▾ nums ← [3, 1, 2]", "  0: 3", "  1: 1", "  2: 2", "n ← 3"]);
    expect(lines.map((line) => line.location)).toEqual([
      "nums",
      "nums[0]",
      "nums[1]",
      "nums[2]",
      "n",
    ]);
  });

  it("opens a list inside a list one level at a time", () => {
    const { vars, heap } = frame({
      grid: [
        [1, 9],
        [3, [4, 5]],
      ],
    });
    const closed = variableLines(vars, heap, "main", new Set([pathAt("grid")]), NONE);
    expect(closed.map(read)).toEqual([
      "▾ grid ← [[1, 9], [3, [4, 5]]]",
      "  ▸ 0: [1, 9]",
      "  ▸ 1: [3, [4, 5]]",
    ]);
    const open = new Set([pathAt("grid"), pathAt("grid", 1), pathAt("grid", 1, 1)]);
    expect(variableLines(vars, heap, "main", open, NONE).map(read)).toEqual([
      "▾ grid ← [[1, 9], [3, [4, 5]]]",
      "  ▸ 0: [1, 9]",
      "  ▾ 1: [3, [4, 5]]",
      "    0: 3",
      "    ▾ 1: [4, 5]",
      "      0: 4",
      "      1: 5",
    ]);
  });

  it("opens a list of more than 100 items into ranges of 100, each opening its items", () => {
    const { vars, heap } = frame({ big: Array.from({ length: 250 }, (_, index) => index) });
    const ranges = variableLines(vars, heap, "main", new Set([pathAt("big")]), NONE).slice(1);
    expect(ranges.map(read)).toEqual(["  ▸ [0 … 99]", "  ▸ [100 … 199]", "  ▸ [200 … 249]"]);
    expect(ranges.map((line) => line.location)).toEqual([
      "big[0 … 99]",
      "big[100 … 199]",
      "big[200 … 249]",
    ]);
    const open = new Set([pathAt("big"), pathAt("big", [200, 100])]);
    const lines = variableLines(vars, heap, "main", open, NONE);
    expect(lines.slice(3, 6).map(read)).toEqual([
      "  ▾ [200 … 249]",
      "    200: 200",
      "    201: 201",
    ]);
    expect(lines).toHaveLength(1 + 3 + 50);
    expect(lines[4]?.location).toBe("big[200]");
  });

  it("keeps a list of exactly 100 items one line per item", () => {
    const { vars, heap } = frame({ hundred: Array.from({ length: 100 }, () => 0) });
    expect(variableLines(vars, heap, "main", new Set([pathAt("hundred")]), NONE)).toHaveLength(101);
  });

  it("nests the ranges so no opened line holds more than 100 lines", () => {
    const { vars, heap } = frame({ huge: Array.from({ length: 20_001 }, () => 0) });
    const top = variableLines(vars, heap, "main", new Set([pathAt("huge")]), NONE).slice(1);
    expect(top.map(read)).toEqual(["  ▸ [0 … 9999]", "  ▸ [10000 … 19999]", "  ▸ [20000 … 20000]"]);
    const open = new Set([pathAt("huge"), pathAt("huge", [10000, 10000])]);
    const inner = variableLines(vars, heap, "main", open, NONE).slice(3, -1);
    expect(inner).toHaveLength(100);
    expect([inner[0], inner.at(-1)].map((line) => line && read(line))).toEqual([
      "    ▸ [10000 … 10099]",
      "    ▸ [19900 … 19999]",
    ]);
  });

  it("keeps a range open when its list grows, and an item open when its list grows into ranges", () => {
    const count = (length: number) => Array.from({ length }, (_, index) => [index]);
    const open = new Set([
      pathAt("grid"),
      pathAt("grid", [100, 100]),
      pathAt("grid", [0, 100]),
      pathAt("grid", 5),
    ]);
    const before = frame({ grid: count(150) });
    expect(variableLines(before.vars, before.heap, "main", open, NONE).map(read)).toContain(
      "  ▾ [100 … 149]",
    );
    const after = frame({ grid: count(160) });
    expect(variableLines(after.vars, after.heap, "main", open, NONE).map(read)).toContain(
      "  ▾ [100 … 159]",
    );
    const hundred = frame({ grid: count(100) });
    const opened = variableLines(hundred.vars, hundred.heap, "main", open, NONE).map(read);
    expect(opened.slice(6, 8)).toEqual(["  ▾ 5: [5]", "    0: 5"]);
    const grown = frame({ grid: count(101) });
    const ranged = variableLines(grown.vars, grown.heap, "main", open, NONE).map(read);
    expect(ranged.slice(7, 9)).toEqual(["    ▾ 5: [5]", "      0: 5"]);
  });

  it("cuts a value of more than 300 characters after its 300th, before its closing mark", () => {
    const { vars, heap } = frame({ big: Array.from({ length: 1_000_000 }, (_, index) => index) });
    const [row] = variableLines(vars, heap, "main", new Set(), NONE);
    const text = row ? joinSpans(row.spans) : "";
    expect(text.startsWith("big ← [0, 1, 2, ")).toBe(true);
    expect(text).toHaveLength("big ← ".length + 300 + "…".length);
    expect(text.endsWith("…")).toBe(true);
    expect(row?.close).toBe("]");
  });

  it("keeps an item closed while the row around it is closed", () => {
    const { vars, heap } = frame({ grid: [[1, 9]] });
    expect(variableLines(vars, heap, "main", new Set([pathAt("grid", 0)]), NONE).map(read)).toEqual(
      ["▸ grid ← [[1, 9]]"],
    );
  });

  it("opens a dict's entries under its row as key: value", () => {
    const { vars, heap } = frame({ ages: { ann: 31, $int3: 0, "$int:3": [1, 2] } });
    const lines = variableLines(vars, heap, "main", new Set([pathAt("ages")]), NONE);
    expect(lines.map(read)).toEqual([
      '▾ ages ← {"ann": 31, "$int3": 0, 3: [1, 2]}',
      '  "ann": 31',
      '  "$int3": 0',
      "  ▸ 3: [1, 2]",
    ]);
    expect(lines.map((line) => line.location)).toEqual([
      "ages",
      'ages["ann"]',
      'ages["$int3"]',
      "ages[3]",
    ]);
  });

  it("gives an empty list or dict no toggle", () => {
    const { vars, heap } = frame({ nums: [], ages: {} });
    const lines = variableLines(
      vars,
      heap,
      "main",
      new Set([pathAt("nums"), pathAt("ages")]),
      NONE,
    );
    expect(lines.map(read)).toEqual(["nums ← []", "ages ← {}"]);
  });

  it("keeps the rows of one routine apart from another's", () => {
    const { vars, heap } = frame({ nums: [1] });
    expect(
      variableLines(vars, heap, "fnId00000001", new Set([pathAt("nums")]), NONE).map(read),
    ).toEqual(["▸ nums ← [1]"]);
  });
});

describe("toTouches", () => {
  it("keeps each place that a step reads or writes, and a write over a read of one place", () => {
    const events: Event[] = [
      { type: "visit", node: 3, nodeId: "nodeId000003" },
      readItems(7, 0, 1),
      writeItem(7, 1),
      { type: "write", nodeId: "nodeId000004", ref: { var: "n" }, value: { t: "int", v: 2 } },
      { type: "compare", nodeId: "nodeId000005", result: true },
    ];
    const touches = toTouches(events);
    expect(touches.vars).toEqual(new Map([["n", "write"]]));
    expect(touches.items).toEqual(
      new Map([
        [
          7,
          new Map([
            [0, "read"],
            [1, "write"],
          ]),
        ],
      ]),
    );
  });

  it("an insertion writes the new item's place, as a write does (views.md, Highlight)", () => {
    const touches = toTouches([
      {
        type: "insert",
        nodeId: "nodeId000006",
        ref: { heap: 7, index: 2 },
        value: { t: "int", v: 5 },
      },
    ]);
    expect(touches.items).toEqual(new Map([[7, new Map([[2, "write"]])]]));
  });

  it("keeps the write of a place that the step reads after writing it", () => {
    const touches = toTouches([writeItem(7, 0), readItems(7, 0)]);
    expect(touches.items.get(7)?.get(0)).toBe("write");
  });
});

describe("the highlight of each line", () => {
  /** Each line as the learner reads it, with its highlight. */
  const highlights = (lines: VariableLine[]) => lines.map((line) => [read(line), line.highlight]);

  it("lights the items that a step reads while the row is open, and the row while it is closed", () => {
    const { vars, heap } = frame({ nums: [3, 1, 2], n: 3 });
    const touches = toTouches([readItems(getHeapId(vars, "nums"), 0, 1)]);
    expect(highlights(variableLines(vars, heap, "main", new Set(), touches))).toEqual([
      ["▸ nums ← [3, 1, 2]", "read"],
      ["n ← 3", null],
    ]);
    const open = new Set([pathAt("nums")]);
    expect(highlights(variableLines(vars, heap, "main", open, touches))).toEqual([
      ["▾ nums ← [3, 1, 2]", null],
      ["  0: 3", "read"],
      ["  1: 1", "read"],
      ["  2: 2", null],
      ["n ← 3", null],
    ]);
  });

  it("lights a closed line in orange when the step writes any place inside it", () => {
    const { vars, heap } = frame({ nums: [3, 1, 2] });
    const nums = getHeapId(vars, "nums");
    const touches = toTouches([readItems(nums, 2), writeItem(nums, 0)]);
    expect(highlights(variableLines(vars, heap, "main", new Set(), touches))).toEqual([
      ["▸ nums ← [3, 1, 2]", "write"],
    ]);
    const open = new Set([pathAt("nums")]);
    expect(highlights(variableLines(vars, heap, "main", open, touches))).toEqual([
      ["▾ nums ← [3, 1, 2]", null],
      ["  0: 3", "write"],
      ["  1: 1", null],
      ["  2: 2", "read"],
    ]);
  });

  it("lights a variable's row when the step assigns the variable, open or closed", () => {
    const { vars, heap } = frame({ nums: [3, 1], n: 2 });
    const value: Value = { t: "list", ref: getHeapId(vars, "nums") };
    const touches = toTouches([
      { type: "write", nodeId: "nodeId000004", ref: { var: "nums" }, value },
    ]);
    expect(highlights(variableLines(vars, heap, "main", new Set(), touches))).toEqual([
      ["▸ nums ← [3, 1]", "write"],
      ["n ← 2", null],
    ]);
    const open = new Set([pathAt("nums")]);
    expect(highlights(variableLines(vars, heap, "main", open, touches))).toEqual([
      ["▾ nums ← [3, 1]", "write"],
      ["  0: 3", null],
      ["  1: 1", null],
      ["n ← 2", null],
    ]);
  });

  it("lights the innermost closed line around a place inside a nested list", () => {
    const { vars, heap } = frame({
      grid: [
        [1, 9],
        [3, [4, 5]],
      ],
    });
    const outer = getHeapId(vars, "grid");
    const touches = toTouches([readItems(getItemList(heap, getItemList(heap, outer, 1), 1), 0)]);
    const lines = (...open: string[]) =>
      highlights(variableLines(vars, heap, "main", new Set(open), touches));
    expect(lines()).toEqual([["▸ grid ← [[1, 9], [3, [4, 5]]]", "read"]]);
    expect(lines(pathAt("grid"))).toEqual([
      ["▾ grid ← [[1, 9], [3, [4, 5]]]", null],
      ["  ▸ 0: [1, 9]", null],
      ["  ▸ 1: [3, [4, 5]]", "read"],
    ]);
    expect(lines(pathAt("grid"), pathAt("grid", 1), pathAt("grid", 1, 1))).toEqual([
      ["▾ grid ← [[1, 9], [3, [4, 5]]]", null],
      ["  ▸ 0: [1, 9]", null],
      ["  ▾ 1: [3, [4, 5]]", null],
      ["    0: 3", null],
      ["    ▾ 1: [4, 5]", null],
      ["      0: 4", "read"],
      ["      1: 5", null],
    ]);
  });

  it("lights the range of a long list that holds the place, and the item's line inside it", () => {
    const { vars, heap } = frame({ big: Array.from({ length: 250 }, (_, index) => index) });
    const touches = toTouches([readItems(getHeapId(vars, "big"), 150)]);
    const ranges = variableLines(vars, heap, "main", new Set([pathAt("big")]), touches);
    expect(highlights(ranges.slice(1))).toEqual([
      ["  ▸ [0 … 99]", null],
      ["  ▸ [100 … 199]", "read"],
      ["  ▸ [200 … 249]", null],
    ]);
    const open = new Set([pathAt("big"), pathAt("big", [100, 100])]);
    const lines = variableLines(vars, heap, "main", open, touches);
    expect(lines.filter((line) => line.highlight !== null).map(read)).toEqual(["    150: 150"]);
  });

  it("lights both rows of a list that two variables hold", () => {
    const { vars, heap } = frame({ nums: [3, 1] });
    const both = new Map<Name, Value>([
      ...vars,
      ["same", { t: "list", ref: getHeapId(vars, "nums") }],
    ]);
    const touches = toTouches([readItems(getHeapId(vars, "nums"), 1)]);
    expect(highlights(variableLines(both, heap, "main", new Set(), touches))).toEqual([
      ["▸ nums ← [3, 1]", "read"],
      ["▸ same ← [3, 1]", "read"],
    ]);
  });

  it("ends its walk at a list that holds itself", () => {
    const heap: Heap = new Map([[1, { type: "list", items: [{ t: "list", ref: 1 }] }]]);
    const vars = new Map<Name, Value>([["loop", { t: "list", ref: 1 }]]);
    const touches = toTouches([readItems(2, 0)]);
    expect(variableLines(vars, heap, "main", new Set(), touches)[0]?.highlight).toBeNull();
  });
});
