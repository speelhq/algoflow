// A variable's view follows its value: inline text, cards up to forty items, a summary beyond.
import { describe, expect, it } from "vitest";
import { toValue } from "@/lang/data";
import type { Data, Heap } from "@/lang/types";
import { CARDS_MAX, toView } from "./views";

function viewData(data: Data) {
  const heap: Heap = new Map();
  return toView(toValue(data, heap), heap);
}

const numbers = (n: number) => Array.from({ length: n }, (_, i) => i * 10);

describe("toView", () => {
  it("writes a number, a text, a boolean, and None as inline text", () => {
    expect(viewData(15)).toEqual({ kind: "inline", text: "15" });
    expect(viewData("a  b")).toEqual({ kind: "inline", text: '"a  b"' });
    expect(viewData(true)).toEqual({ kind: "inline", text: "True" });
    expect(viewData(null)).toEqual({ kind: "inline", text: "None" });
  });

  it("draws a list as one card per item, each with its index and its inline text", () => {
    expect(viewData([4, "x", [1, 2]])).toEqual({
      kind: "cards",
      cards: [
        { index: 0, text: "4" },
        { index: 1, text: '"x"' },
        { index: 2, text: "[1, 2]" },
      ],
    });
    expect(viewData([])).toEqual({ kind: "cards", cards: [] });
  });

  it("draws a list of forty items as cards and a longer one as its summary", () => {
    const forty = viewData(numbers(CARDS_MAX));
    expect(forty.kind === "cards" && forty.cards.length).toBe(CARDS_MAX);
    expect(viewData(numbers(CARDS_MAX + 1))).toEqual({
      kind: "summary",
      length: 41,
      first: [0, 1, 2, 3, 4].map((index) => ({ index, text: String(index * 10) })),
      last: [36, 37, 38, 39, 40].map((index) => ({ index, text: String(index * 10) })),
    });
  });

  it("writes a dict as inline text", () => {
    expect(viewData({ a: 1 })).toEqual({ kind: "inline", text: '{"a": 1}' });
  });
});
