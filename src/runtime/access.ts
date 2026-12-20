// Element access shared by the blocks that read or write list items.
import type { HeapId, NodeId, Value } from "@/lang/types";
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
  const entry = getHeapEntry(ctx.heap, list.ref);
  if (entry.type !== "list") throw new Error("list ref is not a list");
  return { ref: list.ref, items: entry.items };
}

/** `E_TYPE` for a list index that isn't an `int`: the list and the index's type. */
export function listIndexError(index: Value, nodeId: NodeId, ctx: RunContext): never {
  return ctx.fail(nodeId, "E_TYPE", { left: "list", right: typeName(index) });
}

/** An int index, negative from the end; out of range → E_INDEX. */
export function listIndex(items: Value[], index: Value, nodeId: NodeId, ctx: RunContext): number {
  if (index.t !== "int") return listIndexError(index, nodeId, ctx);
  const i = index.v < 0 ? items.length + index.v : index.v;
  if (i < 0 || i >= items.length) {
    return ctx.fail(nodeId, "E_INDEX", { index: index.v, length: items.length });
  }
  return i;
}
