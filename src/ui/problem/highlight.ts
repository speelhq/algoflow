// The lines of `Variables` that a step highlights (`pages.md`, Result tab): for each place that the
// step's events read or wrote, the innermost line that shows the place on each way down to it, in
// the color that the event chooses (`views.md`, Highlight).
import type { Heap, HeapId, Value } from "@/lang/types";
import type { Event, Ref } from "@/runtime/types";
import { placeKey, type VariableLine } from "./variableLines";

/** A read is blue, and a write orange; a place that a step both reads and writes is orange. */
export type Highlight = "read" | "write";

/** The key of a place, the same for two refs that name one place. */
function refKey(ref: Ref): string {
  if ("var" in ref) return `var ${ref.var}`;
  return "index" in ref ? `${ref.heap} index ${ref.index}` : `${ref.heap} key ${ref.key}`;
}

/** Each place that `events` read or wrote, with its highlight, a write winning over a read. */
export function toTouchedRefs(events: readonly Event[]): Array<{ ref: Ref; highlight: Highlight }> {
  const touched = new Map<string, { ref: Ref; highlight: Highlight }>();
  const touch = (ref: Ref, highlight: Highlight) => {
    const known = touched.get(refKey(ref));
    if (!known) touched.set(refKey(ref), { ref, highlight });
    else if (highlight === "write") known.highlight = "write";
  };
  for (const event of events) {
    switch (event.type) {
      case "read":
        for (const ref of event.refs) touch(ref, "read");
        break;
      case "write":
        touch(event.ref, "write");
        break;
      case "visit":
      case "compare":
      case "next":
      case "call":
      case "return":
      case "print":
        break;
      default:
        event satisfies never;
    }
  }
  return [...touched.values()];
}

/** An item of a list or a dict: its entry, its place, and its position in the entry. */
type Inside = { of: HeapId; ref: Ref; position: number };

/** Pushes `value` onto the list that `map` holds at `key`. */
function addTo<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const known = map.get(key);
  if (known) known.push(value);
  else map.set(key, [value]);
}

/** The items that hold each list or dict, by the heap entry they hold. */
function findParents(heap: Heap): Map<HeapId, Inside[]> {
  const parents = new Map<HeapId, Inside[]>();
  for (const [of, entry] of heap) {
    const items: Array<[Ref, Value]> =
      entry.type === "list"
        ? entry.items.map((item, index) => [{ heap: of, index }, item])
        : [...entry.entries].map(([key, item]) => [{ heap: of, key }, item]);
    for (const [position, [ref, item]] of items.entries()) {
      if (item.t === "list" || item.t === "dict") addTo(parents, item.ref, { of, ref, position });
    }
  }
  return parents;
}

/** The position of the item at `ref` in its list or dict: its index, or its key's place in order. */
function toPosition(ref: Exclude<Ref, { var: string }>, heap: Heap): number {
  if ("index" in ref) return ref.index;
  const entry = heap.get(ref.heap);
  return entry?.type === "dict" ? [...entry.entries.keys()].indexOf(ref.key) : -1;
}

/**
 * The highlight of each line of `lines` that a step's `events` touch, by the line's place key:
 * for each place, on each way down to it from a variable, the line that shows it, or else the
 * closest line around it that shows, a closed range or a closed line whose value holds the place.
 */
export function highlightLines(
  lines: readonly VariableLine[],
  heap: Heap,
  events: readonly Event[],
): Map<string, Highlight> {
  const highlights = new Map<string, Highlight>();
  const touched = toTouchedRefs(events);
  if (touched.length === 0) return highlights;

  const showing = new Map<string, VariableLine[]>();
  const closedHolders = new Map<HeapId, VariableLine[]>();
  const closedRanges = new Map<HeapId, Array<VariableLine & { kind: "range" }>>();
  for (const line of lines) {
    if (line.kind === "range") {
      if (line.toggle === "closed") addTo(closedRanges, line.of, line);
      continue;
    }
    addTo(showing, refKey(line.shows), line);
    if (line.holds !== null && line.toggle === "closed") addTo(closedHolders, line.holds, line);
  }
  // Built only for a place that some way reaches through no line that shows it.
  let parents: Map<HeapId, Inside[]> | undefined;

  /**
   * The lines that show the item at `inside`, or the closest lines around it, on every way down
   * to it that doesn't pass an entry of `seen`.
   */
  const findLines = (inside: Inside, seen: ReadonlySet<HeapId>): VariableLine[] => {
    const { of, ref, position } = inside;
    const found = [
      ...(showing.get(refKey(ref)) ?? []),
      ...(closedHolders.get(of) ?? []),
      ...(closedRanges.get(of) ?? []).filter(
        (range) => range.first <= position && position <= range.last,
      ),
    ];
    if (seen.has(of)) return found;
    const next = new Set([...seen, of]);
    parents ??= findParents(heap);
    // A way down through an item that a line shows reaches `of` through that line, which the
    // lines above account for whether it is open or closed; every other way is walked upward.
    const hidden = (parents.get(of) ?? []).filter((outer) => !showing.has(refKey(outer.ref)));
    return [...found, ...hidden.flatMap((outer) => findLines(outer, next))];
  };

  for (const { ref, highlight } of touched) {
    const found =
      "var" in ref
        ? (showing.get(refKey(ref)) ?? [])
        : findLines({ of: ref.heap, ref, position: toPosition(ref, heap) }, new Set());
    for (const line of found) {
      const key = placeKey(line.place);
      if (highlights.get(key) !== "write") highlights.set(key, highlight);
    }
  }
  return highlights;
}
