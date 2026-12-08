// The lines of `Variables` (`pages.md`, Result tab): one row per variable, and under each opened
// line its items, one level at a time, or ranges of them when they are more than one level shows.
import { describe, expect, it } from "vitest";
import { toValue } from "@/lang/data";
import type { Data, Heap, Name, Value } from "@/lang/types";
import { placeKey, variableLines, type Place, type VariableLine } from "./variableLines";

/** The variables of `data` on one heap, as a frame holds them. */
function createFrame(data: Record<Name, Data>): { vars: Map<Name, Value>; heap: Heap } {
  const heap: Heap = new Map();
  const vars = new Map(Object.entries(data).map(([name, each]) => [name, toValue(each, heap)]));
  return { vars, heap };
}

/** Each line as its text, indented two spaces a level, after `>` or `v` when it opens. */
function texts(lines: readonly VariableLine[]): string[] {
  return lines.map((line) => {
    const mark = line.toggle === null ? " " : line.toggle === "open" ? "v" : ">";
    const depth = line.kind === "row" ? 0 : line.depth;
    const text =
      line.kind === "row"
        ? `${line.name} ← ${line.value}`
        : line.kind === "item"
          ? `${line.label}: ${line.value}`
          : `[${line.first} … ${line.last}]`;
    return `${"  ".repeat(depth)}${mark} ${text}`;
  });
}

/** The lines of `data` with the lines at `open` opened. */
function toLines(data: Record<Name, Data>, open: readonly Place[] = []): VariableLine[] {
  const { vars, heap } = createFrame(data);
  const keys = new Set(open.map(placeKey));
  return variableLines(Object.keys(data), vars, heap, (place) => keys.has(placeKey(place)));
}

describe("variableLines", () => {
  it("writes each variable on one row, and a list's or a dict's row opens", () => {
    expect(texts(toLines({ n: 3, s: "a\nb", nums: [1, 3, 2], d: { a: 1 } }))).toEqual([
      "  n ← 3",
      '  s ← "a\\nb"',
      "> nums ← [1, 3, 2]",
      '> d ← {"a": 1}',
    ]);
  });

  it("opens a list's items under its row as index: value, a list inside it one level at a time", () => {
    const data = {
      grid: [
        [1, 9],
        [3, [4, 5]],
      ],
    };
    expect(texts(toLines(data, [["grid"]]))).toEqual([
      "v grid ← [[1, 9], [3, [4, 5]]]",
      "  > 0: [1, 9]",
      "  > 1: [3, [4, 5]]",
    ]);
    expect(texts(toLines(data, [["grid"], ["grid", 1]]))).toEqual([
      "v grid ← [[1, 9], [3, [4, 5]]]",
      "  > 0: [1, 9]",
      "  v 1: [3, [4, 5]]",
      "      0: 3",
      "    > 1: [4, 5]",
    ]);
  });

  it("keeps an item closed while the line around it is closed", () => {
    expect(texts(toLines({ grid: [[1]] }, [["grid", 0]]))).toEqual(["> grid ← [[1]]"]);
  });

  it("opens a dict's entries as key: value, each key written on one line", () => {
    const data = { d: { a: [1, 2], "$int:3": "x" } };
    expect(texts(toLines(data, [["d"], ["d", { key: "s:a" }]]))).toEqual([
      'v d ← {"a": [1, 2], 3: "x"}',
      '  v "a": [1, 2]',
      "      0: 1",
      "      1: 2",
      '    3: "x"',
    ]);
  });

  it("names where each line's value stands, for its toggle", () => {
    const lines = toLines({ d: { a: [[1]] } }, [["d"], ["d", { key: "s:a" }]]);
    expect(lines.map((line) => line.where)).toEqual(["d", 'd["a"]', 'd["a"][0]']);
  });

  it("opens a list of more than 100 items into ranges of 100, each opening its items", () => {
    const nums = Array.from({ length: 250 }, (_, i) => i);
    const lines = toLines({ nums }, [["nums"], ["nums", { first: 200, size: 100 }]]);
    expect(texts(lines).slice(0, 4)).toEqual([
      "v nums ← [0, 1, 2, 3, 4, 5, ...]",
      "  > [0 … 99]",
      "  > [100 … 199]",
      "  v [200 … 249]",
    ]);
    expect(texts(lines).slice(4, 6)).toEqual(["      200: 200", "      201: 201"]);
    expect(lines).toHaveLength(4 + 50);
    expect(lines[4]?.where).toBe("nums[200]");
  });

  it("keeps an opened range and the items in it open while the list grows", () => {
    const open: Place[] = [["nums"], ["nums", { first: 100, size: 100 }], ["nums", 120]];
    const opened = (length: number) =>
      texts(toLines({ nums: Array.from({ length }, () => [0]) }, open)).filter((text) =>
        text.includes("v "),
      );
    expect(opened(150)).toEqual([
      "v nums ← [[0], [0], [0], [0], [0], [0], ...]",
      "  v [100 … 149]",
      "    v 120: [0]",
    ]);
    expect(opened(151)).toEqual([
      "v nums ← [[0], [0], [0], [0], [0], [0], ...]",
      "  v [100 … 150]",
      "    v 120: [0]",
    ]);
  });

  it("writes the rows in the order of names, whatever order the frame holds them in", () => {
    const { vars, heap } = createFrame({ j: 1, x: 2, i: 0 });
    const rows = variableLines(["i", "j", "x"], vars, heap, () => false);
    expect(texts(rows)).toEqual(["  i ← 0", "  j ← 1", "  x ← 2"]);
  });

  it("opens a list of more than 10,000 items into ranges of ranges", () => {
    const nums = Array.from({ length: 10_001 }, (_, i) => i);
    const lines = toLines({ nums }, [["nums"], ["nums", { first: 0, size: 10_000 }]]);
    expect(texts(lines).slice(0, 4)).toEqual([
      "v nums ← [0, 1, 2, 3, 4, 5, ...]",
      "  v [0 … 9999]",
      "    > [0 … 99]",
      "    > [100 … 199]",
    ]);
    expect(texts(lines).at(-1)).toBe("  > [10000 … 10000]");
    expect(lines).toHaveLength(1 + 1 + 100 + 1);
  });
});
