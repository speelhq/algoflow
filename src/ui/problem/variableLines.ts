// The lines of `Variables` (`pages.md`, Result tab): one row per variable of the shown frame,
// written as an assignment on one line, and under each opened row its items, one line each, so a
// nested value opens one level at a time. A list of more than 100 items opens into ranges of its
// items instead, so no opened line holds more than 100 lines under it. Each line keeps its value's
// closing mark apart, so a line that the panel's edge cuts still ends in it (`pages.md`, Values
// on one line). Each line carries what the current step did to the places it shows, which the line
// highlights (`views.md`, Highlight).
import { keyValue } from "@/lang/data";
import type { Heap, HeapId, Name, Routine, Value } from "@/lang/types";
import type { Event, Ref } from "@/runtime/types";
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
  /**
   * What the current step did to the places that the line shows, which the line highlights: its
   * own place, and while it is closed every place inside it (`pages.md`, Result tab); null when the
   * step touched none of them.
   */
  highlight: Touch | null;
};

/** What a step did to a place: read it, or wrote it (`views.md`, Highlight). */
export type Touch = "read" | "write";

/**
 * The places that a step's events read or wrote, each with the stronger of what they did to it:
 * the variables by name, and the items of each list or dict by index or key.
 */
export type Touches = {
  vars: ReadonlyMap<Name, Touch>;
  items: ReadonlyMap<HeapId, ReadonlyMap<number | string, Touch>>;
};

/** A write over a read, because the write is what the step leaves behind (`views.md`, Highlight). */
function strongerTouch(a: Touch | undefined, b: Touch): Touch;
function strongerTouch(a: Touch | null, b: Touch | null): Touch | null;
function strongerTouch(a: Touch | null | undefined, b: Touch | null): Touch | null {
  return a === "write" || b === "write" ? "write" : (a ?? b);
}

/** The places that `event` reads or writes, with what it does to them; null for none. */
function eventTouch(event: Event): { refs: readonly Ref[]; touch: Touch } | null {
  switch (event.type) {
    case "read":
      return { refs: event.refs, touch: "read" };
    case "write":
    case "insert":
      return { refs: [event.ref], touch: "write" };
    case "visit":
    case "compare":
    case "next":
    case "call":
    case "return":
    case "print":
      return null;
  }
}

/** The places that a step's events read or wrote (`stepEvents`). */
export function toTouches(events: readonly Event[]): Touches {
  const vars = new Map<Name, Touch>();
  const items = new Map<HeapId, Map<number | string, Touch>>();
  for (const event of events) {
    const touched = eventTouch(event);
    if (!touched) continue;
    for (const ref of touched.refs) {
      if ("var" in ref) {
        vars.set(ref.var, strongerTouch(vars.get(ref.var), touched.touch));
        continue;
      }
      const places = items.get(ref.heap) ?? new Map<number | string, Touch>();
      const place = "index" in ref ? ref.index : ref.key;
      places.set(place, strongerTouch(places.get(place), touched.touch));
      items.set(ref.heap, places);
    }
  }
  return { vars, items };
}

/** The most lines that an opened line holds under it (`pages.md`, Result tab). */
const MOST_LINES = 100;

/** The items from `start` to `end`, `end` left out, of the list `list` that stands at `location`. */
type ItemRange = {
  list: HeapId;
  items: readonly Value[];
  start: number;
  end: number;
  location: string;
};

/** A segment of a line's path: an item's index or dict key, or a range's first index and size. */
type Segment = number | string | readonly [number, number];

/**
 * A line under an opened line, each with its label and its place as code: an item of the list or
 * dict `parent`, whose path segment is its index or key, or a range of a long list's items, whose
 * segment is its first index and size.
 */
type Item = { label: string; location: string } & (
  | { segment: number | string; parent: HeapId; value: Value }
  | { segment: readonly [number, number]; range: ItemRange }
);

/** What the lines show: the heap, the paths of the opened lines, and the current step's touches. */
type Shown = { heap: Heap; open: ReadonlySet<string>; touches: Touches };

/**
 * The lines of a list's items in `range`: one per item, or else ranges that each hold a power of
 * 100 of them, the smallest that leaves at most 100 ranges.
 */
function rangeItems({ list, items, start, end, location }: ItemRange): Item[] {
  if (end - start <= MOST_LINES) {
    return items.slice(start, end).map((value, offset) => {
      const index = start + offset;
      return {
        segment: index,
        parent: list,
        label: `${index}: `,
        location: `${location}[${index}]`,
        value,
      };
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
      range: { list, items, start: from, end: to, location },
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
    const list = value.ref;
    return rangeItems({ list, items: entry.items, start: 0, end: entry.items.length, location });
  }
  return [...entry.entries].map(([key, item]) => {
    const text = valueText(keyValue(key), heap);
    return {
      segment: key,
      parent: value.ref,
      label: `${text}: `,
      location: `${location}[${text}]`,
      value: item,
    };
  });
}

/**
 * The strongest touch of the places inside a list or a dict, at any depth; null for any other
 * value. `seen` holds the lists and dicts already walked, so a list that holds itself ends the walk.
 */
function innerTouch(value: Value, shown: Shown, seen: Set<HeapId>): Touch | null {
  if (value.t !== "list" && value.t !== "dict") return null;
  if (shown.touches.items.size === 0 || seen.has(value.ref)) return null;
  seen.add(value.ref);
  const entry = getHeapEntry(shown.heap, value.ref);
  if (entry.type === "list") {
    const range = { list: value.ref, items: entry.items, start: 0, end: entry.items.length };
    return rangeTouch(range, shown, seen);
  }
  const places = shown.touches.items.get(value.ref);
  let found: Touch | null = null;
  for (const [key, item] of entry.entries) {
    if (found === "write") break;
    found = strongerTouch(found, places?.get(key) ?? null);
    found = strongerTouch(found, innerTouch(item, shown, seen));
  }
  return found;
}

/**
 * The strongest touch of a range of a list's items and of the places inside them. It looks up each
 * index of the range, so its cost is the range's, however many places the step touched.
 */
function rangeTouch(
  { list, items, start, end }: Omit<ItemRange, "location">,
  shown: Shown,
  seen: Set<HeapId>,
): Touch | null {
  const places = shown.touches.items.get(list);
  let found: Touch | null = null;
  for (let index = start; index < end && found !== "write"; index += 1) {
    found = strongerTouch(found, places?.get(index) ?? null);
    const item = items[index];
    if (item) found = strongerTouch(found, innerTouch(item, shown, seen));
  }
  return found;
}

/** Where a line stands: its path segments from the routine, and its opened lines around it. */
type At = { segments: Segment[]; depth: number };

/** The lines of `items` under an opened line, each followed by its own lines when it is open. */
function itemLines(items: Item[], shown: Shown, at: At): VariableLine[] {
  return items.flatMap((item) => {
    const segments = [...at.segments, item.segment];
    if ("value" in item) {
      const own = shown.touches.items.get(item.parent)?.get(item.segment) ?? null;
      return toLines(
        item.value,
        shown,
        { segments, depth: at.depth },
        item.location,
        own,
        (text) => ({
          label: item.label,
          spans: [{ text }],
        }),
      );
    }
    const path = JSON.stringify(segments);
    const isOpen = shown.open.has(path);
    const line: VariableLine = {
      path,
      depth: at.depth,
      label: item.label,
      spans: [],
      close: "",
      opens: true,
      open: isOpen,
      location: item.location,
      // A range is no place of its own, so only the items inside it light it.
      highlight: isOpen ? null : rangeTouch(item.range, shown, new Set()),
    };
    if (!isOpen) return [line];
    // The items of a range keep the path of the line around the range, as its index alone names
    // an item.
    const under = { segments: at.segments, depth: at.depth + 1 };
    return [line, ...itemLines(rangeItems(item.range), shown, under)];
  });
}

/**
 * A value's line, and the lines under it when it is open. `own` is the step's touch of the place
 * that holds the value, which lights the line whether it is open or closed.
 */
function toLines(
  value: Value,
  shown: Shown,
  at: At,
  location: string,
  own: Touch | null,
  write: (text: string) => Pick<VariableLine, "label" | "spans">,
): VariableLine[] {
  const path = JSON.stringify(at.segments);
  const opens = holdsItems(value, shown.heap);
  const isOpen = opens && shown.open.has(path);
  const { text, close } = valueTextParts(value, shown.heap);
  const line: VariableLine = {
    path,
    depth: at.depth,
    ...write(text),
    close,
    opens,
    open: isOpen,
    location,
    highlight: isOpen ? own : strongerTouch(own, innerTouch(value, shown, new Set())),
  };
  if (!isOpen) return [line];
  const under = { segments: at.segments, depth: at.depth + 1 };
  return [line, ...itemLines(toItems(value, shown.heap, location), shown, under)];
}

/**
 * The lines of a frame's variables, in the frame's order: each variable's row, written as an
 * assignment writes it (`n ← 15`), whose value comes last, so its closing mark ends the row; and
 * under a row whose path `open` holds, its items as `index: value` or `key: value`. Each line
 * carries what the step did to the places it shows, as `touches` holds them; a row's own place is
 * its variable, which only a write touches, because reading a variable emits no event.
 */
export function variableLines(
  vars: ReadonlyMap<Name, Value>,
  heap: Heap,
  routine: Routine,
  open: ReadonlySet<string>,
  touches: Touches,
): VariableLine[] {
  const shown = { heap, open, touches };
  return [...vars].flatMap(([name, value]) => {
    const at = { segments: [routine, name], depth: 0 };
    const own = touches.vars.get(name) ?? null;
    return toLines(value, shown, at, name, own, (text) => ({
      label: null,
      spans: assignmentSpans(name, text),
    }));
  });
}
