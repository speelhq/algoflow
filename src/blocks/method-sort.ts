// The method `sort`: `nums.sort()` orders a list's items as `<` orders them, keeping equal items in
// their order, as Python's stable sort does, with one `write` for each place whose value changes,
// in the order of the places. Each `write` carries in `from` a written place that held its value
// before, taking places of the same value in their order, so the `from` places are the written
// places (`interpreter.md`, Events, `write`).
import type { Value } from "@/lang/types";
import { typeError } from "@/runtime/access";
import { compare } from "@/runtime/values";
import { defineMethod } from "./method";

/** Whether two values are the same value of the same type, as a place keeps it: the same list or
 * dict, or the same number, text, or bool, with -0.0 apart from 0.0. */
function isSameValue(a: Value, b: Value): boolean {
  if (a.t === "none" || b.t === "none") return a.t === b.t;
  if ("ref" in a || "ref" in b) return "ref" in a && "ref" in b && a.t === b.t && a.ref === b.ref;
  return a.t === b.t && Object.is(a.v, b.v);
}

export const sort = defineMethod({
  name: "sort",
  on: "list",
  category: "list",
  params: [],
  statement: true,
  *evaluate(receiver, _args, block, ctx) {
    const { items } = receiver;
    const [first, ...rest] = items;
    // Every item after the first is ordered with it, so a list of one item, as in Python, compares
    // nothing.
    const unordered = rest.find((item) => first && compare(first, item) === undefined);
    if (first && unordered) return typeError(block.id, first, unordered, ctx);
    const sorted = items.toSorted((a, b) => compare(a, b) ?? 0);
    const changed = items.flatMap((old, index) => {
      const value = sorted[index];
      return value && !isSameValue(old, value) ? [{ index, old, value }] : [];
    });
    const sources = [...changed];
    for (const { index, value } of changed) {
      // The changed places held the sorted values before, only in another order.
      const source = sources.find(({ old }) => isSameValue(old, value));
      if (!source) throw new Error(`sort: no changed place held the value of place ${index}`);
      sources.splice(sources.indexOf(source), 1);
      items[index] = value;
      yield {
        type: "write",
        nodeId: block.id,
        ref: { heap: receiver.ref, index },
        value,
        from: { heap: receiver.ref, index: source.index },
      };
    }
    return { t: "none" };
  },
});
