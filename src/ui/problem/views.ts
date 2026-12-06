// The view of each variable in the `Result` tab, chosen by its value alone (`views.md`, Choosing a
// view). The grid and the dict views are not drawn yet, so a list of lists is drawn as cards and a
// dict as inline text.
import type { Heap, Value } from "@/lang/types";
import { getHeapEntry } from "@/runtime/values";
import { valueText } from "@/ui/chart/text";

/** The most items that the cards view draws; a longer list is drawn as its summary. */
export const CARDS_MAX = 40;
/** The items that a summary draws at each end of the list. */
export const SUMMARY_END = 5;

/** One item of a list: its index, and its value as inline text. */
export type Card = { index: number; text: string };

export type View =
  | { kind: "inline"; text: string }
  | { kind: "cards"; cards: Card[] }
  | { kind: "summary"; length: number; first: Card[]; last: Card[] };

export function toView(value: Value, heap: Heap): View {
  if (value.t === "list") {
    const entry = getHeapEntry(heap, value.ref);
    if (entry.type === "list") {
      const cards = entry.items.map((item, index) => ({ index, text: valueText(item, heap) }));
      if (cards.length <= CARDS_MAX) return { kind: "cards", cards };
      return {
        kind: "summary",
        length: cards.length,
        first: cards.slice(0, SUMMARY_END),
        last: cards.slice(-SUMMARY_END),
      };
    }
  }
  return { kind: "inline", text: valueText(value, heap) };
}
