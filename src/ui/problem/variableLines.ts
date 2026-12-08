// The lines of `Variables` (`pages.md`, Result tab): one row per variable of the shown frame, in the
// order that its routine declares them, and under each opened line its value's items, one line
// each, or ranges of them when they are more than one level shows. Each line has a place, which
// keeps it open across steps: its variable's name and the items down to it, or for a range the
// value that holds it and its first item and size, none of which a growing value changes.
import { keyValue } from "@/lang/data";
import type { Heap, HeapId, Name, Value } from "@/lang/types";
import type { Ref } from "@/runtime/types";
import { getHeapEntry } from "@/runtime/values";
import { valueText } from "@/ui/chart/text";

/** The most lines that one opened level shows; a value of more items opens into ranges. */
export const LEVEL_LINES = 100;

/** A step from a value down to one of its items: a list's index or a dict entry's key. */
type ItemStep = number | { key: string };

/** The place of a value: its variable's name and the items down to it. */
type ValuePlace = readonly [Name, ...ItemStep[]];

/** A range of a value's items: its first item, and how many items it holds at most. */
type RangeStep = { first: number; size: number };

/** A line's place: a value's, or for a range, the value's place and the range. */
export type Place = ValuePlace | readonly [Name, ...ItemStep[], RangeStep];

/** Whether a line opens, and if so whether it is open. */
export type Toggle = "open" | "closed" | null;

export type VariableLine =
  /** A variable's row: its name and its value on one line. */
  | (ValueLine & { kind: "row"; name: Name })
  /** An item or an entry: its label is `0` or `"a"`. */
  | (ValueLine & { kind: "item"; depth: number; label: string })
  /** Items `first` to `last` of the list or dict `of`, too long for one level. */
  | (Line & { kind: "range"; depth: number; of: HeapId; first: number; last: number });

/**
 * A line that shows one place, `shows`, and its value on one line; `holds` is the value's heap
 * entry when the value is a list or a dict, whose items the line opens.
 */
type ValueLine = Line & { shows: Ref; value: string; holds: HeapId | null };

/**
 * What every line has: its place, whether it opens, and where its value stands as a block would
 * write it, such as `nums[1]`, or `nums[0 … 99]` for a range, which names its toggle.
 */
type Line = { place: Place; toggle: Toggle; where: string };

/** One item of a value, before it becomes a line: `shows` is its place. */
type Item = { step: ItemStep; label: string; value: Value; shows: Ref };

/** The items of a list or a dict, in order; none for any other value. */
function toItems(value: Value, heap: Heap): Item[] {
  if (value.t === "list") {
    const entry = getHeapEntry(heap, value.ref);
    if (entry.type !== "list") return [];
    return entry.items.map((item, index) => ({
      step: index,
      label: String(index),
      value: item,
      shows: { heap: value.ref, index },
    }));
  }
  if (value.t === "dict") {
    const entry = getHeapEntry(heap, value.ref);
    if (entry.type !== "dict") return [];
    return [...entry.entries].map(([key, item]) => ({
      step: { key },
      label: valueText(keyValue(key), heap),
      value: item,
      shows: { heap: value.ref, key },
    }));
  }
  return [];
}

/** The heap entry of a list or a dict, whose items its line opens; null for any other value. */
function findHolds(value: Value): HeapId | null {
  return value.t === "list" || value.t === "dict" ? value.ref : null;
}

/** A range of items as its line writes it: `0 … 99`. */
export function rangeText(first: number, last: number): string {
  return `${first} … ${last}`;
}

/** The size of each range that keeps `count` items to at most `LEVEL_LINES` lines: 1 when they fit. */
function rangeSize(count: number): number {
  let size = 1;
  while (Math.ceil(count / size) > LEVEL_LINES) size *= LEVEL_LINES;
  return size;
}

/** The key that the set of open lines holds for a place. */
export function placeKey(place: Place): string {
  return JSON.stringify(place);
}

/**
 * Every line of `Variables` for `vars`, in order: a row for each of `names` that `vars` holds, and
 * under each line that `isOpen` reports open, the lines of its items.
 */
export function variableLines(
  names: readonly Name[],
  vars: ReadonlyMap<Name, Value>,
  heap: Heap,
  isOpen: (place: Place) => boolean,
): VariableLine[] {
  const lines: VariableLine[] = [];
  const toggle = (place: Place, opens: boolean): Toggle =>
    opens ? (isOpen(place) ? "open" : "closed") : null;

  /**
   * The lines of `items`, from item `offset` of the value at `place`, which `where` writes, at
   * `depth`: as ranges when they are too many for one level.
   */
  const addItems = (
    place: ValuePlace,
    where: string,
    of: HeapId,
    items: readonly Item[],
    offset: number,
    depth: number,
  ) => {
    const size = rangeSize(items.length);
    if (size > 1) {
      for (let start = 0; start < items.length; start += size) {
        const end = Math.min(start + size, items.length);
        const first = offset + start;
        const last = offset + end - 1;
        const at: Place = [...place, { first, size }];
        lines.push({
          kind: "range",
          place: at,
          depth,
          of,
          first,
          last,
          toggle: toggle(at, true),
          where: `${where}[${rangeText(first, last)}]`,
        });
        if (isOpen(at)) addItems(place, where, of, items.slice(start, end), first, depth + 1);
      }
      return;
    }
    for (const item of items) {
      const at: ValuePlace = [...place, item.step];
      const holds = findHolds(item.value);
      const itemWhere = `${where}[${item.label}]`;
      lines.push({
        kind: "item",
        place: at,
        depth,
        label: item.label,
        shows: item.shows,
        value: valueText(item.value, heap),
        holds,
        toggle: toggle(at, holds !== null),
        where: itemWhere,
      });
      if (holds !== null && isOpen(at)) {
        addItems(at, itemWhere, holds, toItems(item.value, heap), 0, depth + 1);
      }
    }
  };

  for (const name of names) {
    const value = vars.get(name);
    if (value === undefined) continue;
    const place: ValuePlace = [name];
    const holds = findHolds(value);
    lines.push({
      kind: "row",
      place,
      name,
      shows: { var: name },
      value: valueText(value, heap),
      holds,
      toggle: toggle(place, holds !== null),
      where: name,
    });
    if (holds !== null && isOpen(place)) addItems(place, name, holds, toItems(value, heap), 0, 1);
  }
  return lines;
}
