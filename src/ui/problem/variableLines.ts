// The lines of `Variables` (`pages.md`, Result tab): one row per variable of the shown frame,
// written as an assignment on one line, and under each opened row its items, one line each, so a
// nested value opens one level at a time. Every line writes its value whole, because the panel's
// edge, not a count of items, cuts it, and keeps its value's closing mark apart, so a cut line
// still ends in it (`pages.md`, Values on one line).
import { keyValue } from "@/lang/data";
import type { Heap, Name, Routine, Value } from "@/lang/types";
import { getHeapEntry } from "@/runtime/values";
import { assignmentSpans, type NotationSpan, valueText } from "@/ui/chart/text";

/** A line of `Variables`: a variable's row, or an item's line under an opened row. */
export type VariableLine = {
  /**
   * The line's place among the rows, which the editor store keeps open (`toggleLine`): the
   * routine, the variable, and each item's index or dict key from the row down.
   */
  path: string;
  /** The opened rows around the line: 0 for a variable's row. */
  depth: number;
  /** An item's index or key as a value on one line, which `: ` follows; null for a row. */
  label: string | null;
  /** The line's text up to its value's closing mark. */
  spans: NotationSpan[];
  /**
   * The closing mark of the line's value, `]`, `}`, or `"`, which follows `spans` and stays after
   * the `…` where the panel's edge cuts the line; "" for a value written without marks.
   */
  close: string;
  /** The line holds a list or a dict with an item, which a toggle opens under it. */
  opens: boolean;
  open: boolean;
  /** The line's place as code, `nums[0]`, which names its toggle. */
  location: string;
};

/**
 * The kinds of value written between marks, `[…]`, `{…}`, and `"…"`, whose closing mark a line
 * keeps after the `…` where the panel's edge cuts it (`pages.md`, Values on one line).
 */
const ENCLOSED: ReadonlySet<Value["t"]> = new Set(["list", "dict", "str"]);

/** An item of a list or a dict: its path segment, its label, and its value. */
type Item = { segment: number | string; label: string; value: Value };

/** The items of a list or a dict, in order; none for any other value. */
function toItems(value: Value, heap: Heap): Item[] {
  if (value.t !== "list" && value.t !== "dict") return [];
  const entry = getHeapEntry(heap, value.ref);
  if (entry.type === "list") {
    return entry.items.map((item, index) => ({
      segment: index,
      label: String(index),
      value: item,
    }));
  }
  return [...entry.entries].map(([key, item]) => ({
    segment: key,
    label: valueText(keyValue(key), heap),
    value: item,
  }));
}

/** The lines of one value's items under its opened line, each followed by its own items. */
function itemLines(
  value: Value,
  heap: Heap,
  open: ReadonlySet<string>,
  at: { segments: Array<number | string>; depth: number; location: string },
): VariableLine[] {
  return toItems(value, heap).flatMap((item) => {
    const segments = [...at.segments, item.segment];
    const location = `${at.location}[${item.label}]`;
    return toLines(item.value, heap, open, { segments, depth: at.depth, location }, (text) => ({
      label: item.label,
      spans: [{ text }],
    }));
  });
}

/** A value's line, and its items' lines when it is open. */
function toLines(
  value: Value,
  heap: Heap,
  open: ReadonlySet<string>,
  at: { segments: Array<number | string>; depth: number; location: string },
  write: (text: string) => Pick<VariableLine, "label" | "spans">,
): VariableLine[] {
  const path = JSON.stringify(at.segments);
  const opens = toItems(value, heap).length > 0;
  const isOpen = opens && open.has(path);
  const text = valueText(value, heap, { whole: true });
  const close = ENCLOSED.has(value.t) ? text.slice(-1) : "";
  const line: VariableLine = {
    path,
    depth: at.depth,
    ...write(text.slice(0, text.length - close.length)),
    close,
    opens,
    open: isOpen,
    location: at.location,
  };
  if (!isOpen) return [line];
  return [line, ...itemLines(value, heap, open, { ...at, depth: at.depth + 1 })];
}

/**
 * The lines of a frame's variables, in the frame's order: each variable's row, written as an
 * assignment writes it (`n ← 15`), whose value comes last, so its closing mark ends the row; and
 * under a row whose path `open` holds, its items as `index: value` or `key: value`.
 */
export function variableLines(
  vars: ReadonlyMap<Name, Value>,
  heap: Heap,
  routine: Routine,
  open: ReadonlySet<string>,
): VariableLine[] {
  return [...vars].flatMap(([name, value]) =>
    toLines(value, heap, open, { segments: [routine, name], depth: 0, location: name }, (text) => ({
      label: null,
      spans: assignmentSpans(name, text),
    })),
  );
}
