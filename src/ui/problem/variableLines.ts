// The lines of `Variables` (`pages.md`, Result tab): one row per variable of the shown frame,
// written as an assignment on one line, and under each opened row its items, one line each, so a
// nested value opens one level at a time. A list of more than 100 items opens into ranges of its
// items instead, so no opened line holds more than 100 lines under it. Each line keeps its value's
// closing mark apart, so a line that the panel's edge cuts still ends in it (`pages.md`, Values
// on one line).
import { keyValue } from "@/lang/data";
import type { Heap, Name, Routine, Value } from "@/lang/types";
import { getHeapEntry } from "@/runtime/values";
import { assignmentSpans, type NotationSpan, valueText, valueTextParts } from "@/ui/chart/text";

/** A line of `Variables`: a variable's row, an item's line, or a range of a long list's items. */
export type VariableLine = {
  /**
   * The line's place among the rows, which the editor store keeps open (`toggleLine`): the
   * routine, the variable, and the index or dict key of each item from the row down, so an item's
   * line keeps its place when its list grows into ranges; a range's line adds its first index
   * and its size, so it keeps its place when its last range grows.
   */
  path: string;
  /** The opened lines around the line: 0 for a variable's row. */
  depth: number;
  /**
   * The words before the line's value: an item's index or key and `: ` (`0: `), or a range of a
   * long list's indexes (`[0 … 99]`), which has no value; null for a row.
   */
  label: string | null;
  /** The line's text up to its value's closing mark. */
  spans: NotationSpan[];
  /**
   * The closing mark of the line's value, `]`, `}`, or `"`, which follows `spans` and stays after
   * the `…` where the panel's edge cuts the line; "" for a value written without marks.
   */
  close: string;
  /** The line holds items or ranges, which a toggle opens under it. */
  opens: boolean;
  open: boolean;
  /** The line's place as code, `nums[0]` or `nums[0 … 99]`, which names its toggle. */
  location: string;
};

/** The most lines that an opened line holds under it (`pages.md`, Result tab). */
const MOST_LINES = 100;

/** The items from `start` to `end`, `end` left out, of a list that stands at `location`. */
type ItemRange = { items: readonly Value[]; start: number; end: number; location: string };

/** A segment of a line's path: an item's index or dict key, or a range's first index and size. */
type Segment = number | string | readonly [number, number];

/**
 * A line under an opened line: an item of a list or a dict, or a range of a long list's items,
 * each with its path segment, its label, and its place as code.
 */
type Item = { segment: Segment; label: string; location: string } & (
  | { value: Value }
  | { range: ItemRange }
);

/**
 * The lines of a list's items in `range`: one per item, or else ranges that each hold a power of
 * 100 of them, the smallest that leaves at most 100 ranges.
 */
function rangeItems({ items, start, end, location }: ItemRange): Item[] {
  if (end - start <= MOST_LINES) {
    return items.slice(start, end).map((value, offset) => {
      const index = start + offset;
      return { segment: index, label: `${index}: `, location: `${location}[${index}]`, value };
    });
  }
  let size = MOST_LINES;
  while (end - start > size * MOST_LINES) size *= MOST_LINES;
  const ranges: Item[] = [];
  for (let from = start; from < end; from += size) {
    const to = Math.min(from + size, end);
    const indexes = `${from} … ${to - 1}`;
    ranges.push({
      segment: [from, size],
      label: `[${indexes}]`,
      location: `${location}[${indexes}]`,
      range: { items, start: from, end: to, location },
    });
  }
  return ranges;
}

/** Whether a value is a list or a dict that holds an item, which its line opens. */
function holdsItems(value: Value, heap: Heap): boolean {
  if (value.t !== "list" && value.t !== "dict") return false;
  const entry = getHeapEntry(heap, value.ref);
  return entry.type === "list" ? entry.items.length > 0 : entry.entries.size > 0;
}

/** The lines under a list or a dict at `location`, in order; none for any other value. */
function toItems(value: Value, heap: Heap, location: string): Item[] {
  if (value.t !== "list" && value.t !== "dict") return [];
  const entry = getHeapEntry(heap, value.ref);
  if (entry.type === "list") {
    return rangeItems({ items: entry.items, start: 0, end: entry.items.length, location });
  }
  return [...entry.entries].map(([key, item]) => {
    const text = valueText(keyValue(key), heap);
    return { segment: key, label: `${text}: `, location: `${location}[${text}]`, value: item };
  });
}

/** Where a line stands: its path segments from the routine, and its opened lines around it. */
type At = { segments: Segment[]; depth: number };

/** The lines of `items` under an opened line, each followed by its own lines when it is open. */
function itemLines(items: Item[], heap: Heap, open: ReadonlySet<string>, at: At): VariableLine[] {
  return items.flatMap((item) => {
    const segments = [...at.segments, item.segment];
    if ("value" in item) {
      return toLines(
        item.value,
        heap,
        open,
        { segments, depth: at.depth },
        item.location,
        (text) => ({
          label: item.label,
          spans: [{ text }],
        }),
      );
    }
    const path = JSON.stringify(segments);
    const isOpen = open.has(path);
    const line: VariableLine = {
      path,
      depth: at.depth,
      label: item.label,
      spans: [],
      close: "",
      opens: true,
      open: isOpen,
      location: item.location,
    };
    if (!isOpen) return [line];
    // The items of a range keep the path of the line around the range, as its index alone names
    // an item.
    const under = { segments: at.segments, depth: at.depth + 1 };
    return [line, ...itemLines(rangeItems(item.range), heap, open, under)];
  });
}

/** A value's line, and the lines under it when it is open. */
function toLines(
  value: Value,
  heap: Heap,
  open: ReadonlySet<string>,
  at: At,
  location: string,
  write: (text: string) => Pick<VariableLine, "label" | "spans">,
): VariableLine[] {
  const path = JSON.stringify(at.segments);
  const opens = holdsItems(value, heap);
  const isOpen = opens && open.has(path);
  const { text, close } = valueTextParts(value, heap);
  const line: VariableLine = {
    path,
    depth: at.depth,
    ...write(text),
    close,
    opens,
    open: isOpen,
    location,
  };
  if (!isOpen) return [line];
  const under = { segments: at.segments, depth: at.depth + 1 };
  return [line, ...itemLines(toItems(value, heap, location), heap, open, under)];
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
    toLines(value, heap, open, { segments: [routine, name], depth: 0 }, name, (text) => ({
      label: null,
      spans: assignmentSpans(name, text),
    })),
  );
}
