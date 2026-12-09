import { describe, expect, it } from "vitest";
import { toValue } from "@/lang/data";
import type { Data, Heap, Name, Value } from "@/lang/types";
import { joinSpans } from "@/ui/chart/text";
import { variableLines, type VariableLine } from "./variableLines";

/** A frame's variables from `Data`, on one heap. */
function frame(vars: Record<Name, Data>): { vars: Map<Name, Value>; heap: Heap } {
  const heap: Heap = new Map();
  const values = new Map(Object.entries(vars).map(([name, data]) => [name, toValue(data, heap)]));
  return { vars: values, heap };
}

/** A line as the learner reads it, indented two spaces for each opened row around it. */
function read(line: VariableLine): string {
  const label = line.label === null ? "" : `${line.label}: `;
  const toggle = line.opens ? (line.open ? "▾ " : "▸ ") : "";
  return `${"  ".repeat(line.depth)}${toggle}${label}${joinSpans(line.spans)}${line.close}`;
}

/** The path that `variableLines` gives the line at `segments` of `main`. */
const pathAt = (...segments: Array<number | string>) => JSON.stringify(["main", ...segments]);

describe("variableLines", () => {
  it("writes each variable on one row as an assignment writes it", () => {
    const { vars, heap } = frame({ n: 15, s: "a b", nums: [3, 1, 2] });
    const lines = variableLines(vars, heap, "main", new Set());
    expect(lines.map(read)).toEqual(["n ← 15", 's ← "a b"', "▸ nums ← [3, 1, 2]"]);
    expect(lines[0]?.spans[0]).toEqual({ text: "n", variable: true });
  });

  it("keeps the closing mark of a list, a dict, or a text apart from the rest of its line", () => {
    const { vars, heap } = frame({ nums: [3, 1], ages: { ann: 31 }, s: "ab", n: 15, ok: true });
    const lines = variableLines(vars, heap, "main", new Set([pathAt("nums")]));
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
    expect(variableLines(vars, heap, "main", new Set([pathAt("grid")])).map(read)).toEqual([
      "▾ grid ← [[4, 9, 2, 7, 1, 8, 3]]",
      "  ▸ 0: [4, 9, 2, 7, 1, 8, 3]",
    ]);
  });

  it("opens a list's items under its row as index: value", () => {
    const { vars, heap } = frame({ nums: [3, 1, 2], n: 3 });
    const lines = variableLines(vars, heap, "main", new Set([pathAt("nums")]));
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
    const closed = variableLines(vars, heap, "main", new Set([pathAt("grid")]));
    expect(closed.map(read)).toEqual([
      "▾ grid ← [[1, 9], [3, [4, 5]]]",
      "  ▸ 0: [1, 9]",
      "  ▸ 1: [3, [4, 5]]",
    ]);
    const open = new Set([pathAt("grid"), pathAt("grid", 1), pathAt("grid", 1, 1)]);
    expect(variableLines(vars, heap, "main", open).map(read)).toEqual([
      "▾ grid ← [[1, 9], [3, [4, 5]]]",
      "  ▸ 0: [1, 9]",
      "  ▾ 1: [3, [4, 5]]",
      "    0: 3",
      "    ▾ 1: [4, 5]",
      "      0: 4",
      "      1: 5",
    ]);
  });

  it("keeps an item closed while the row around it is closed", () => {
    const { vars, heap } = frame({ grid: [[1, 9]] });
    expect(variableLines(vars, heap, "main", new Set([pathAt("grid", 0)])).map(read)).toEqual([
      "▸ grid ← [[1, 9]]",
    ]);
  });

  it("opens a dict's entries under its row as key: value", () => {
    const { vars, heap } = frame({ ages: { ann: 31, $int3: 0, "$int:3": [1, 2] } });
    const lines = variableLines(vars, heap, "main", new Set([pathAt("ages")]));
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
    const lines = variableLines(vars, heap, "main", new Set([pathAt("nums"), pathAt("ages")]));
    expect(lines.map(read)).toEqual(["nums ← []", "ages ← {}"]);
  });

  it("keeps the rows of one routine apart from another's", () => {
    const { vars, heap } = frame({ nums: [1] });
    expect(variableLines(vars, heap, "fnId00000001", new Set([pathAt("nums")])).map(read)).toEqual([
      "▸ nums ← [1]",
    ]);
  });
});
