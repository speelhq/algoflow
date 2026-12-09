// Element access shared by the blocks that read or write list items.
import type { Heap, HeapId, NodeId, Value } from "@/lang/types";
import type { RunContext } from "@/blocks/types";
import { getHeapEntry, typeName } from "./values";

/** `E_TYPE` with the operand type names. */
export function typeError(nodeId: NodeId, left: Value, right: Value, ctx: RunContext): never {
  return ctx.fail(nodeId, "E_TYPE", {
    left: typeName(left),
    right: typeName(right),
  });
}

export function asList(
  list: Value,
  nodeId: NodeId,
  ctx: RunContext,
  other: Value,
): { ref: HeapId; items: Value[] } {
  if (list.t !== "list") return typeError(nodeId, list, other, ctx);
  return { ref: list.ref, items: getListItems(ctx.heap, list.ref) };
}

/** The items of the list at heap entry `ref`, which a block may change. */
export function getListItems(heap: Heap, ref: HeapId): Value[] {
  const entry = getHeapEntry(heap, ref);
  if (entry.type !== "list") throw new Error("list ref is not a list");
  return entry.items;
}

/** The int that a list position holds, as given; one that isn't an int → E_TYPE. */
export function toPositionInt(index: Value, nodeId: NodeId, ctx: RunContext): number {
  if (index.t !== "int") {
    return ctx.fail(nodeId, "E_TYPE", { left: "list", right: typeName(index) });
  }
  return index.v;
}

/** An int index, negative from the end; out of range → E_INDEX. */
export function listIndex(items: Value[], index: Value, nodeId: NodeId, ctx: RunContext): number {
  const given = toPositionInt(index, nodeId, ctx);
  const i = given < 0 ? items.length + given : given;
  if (i < 0 || i >= items.length) {
    return ctx.fail(nodeId, "E_INDEX", { index: given, length: items.length });
  }
  return i;
}
