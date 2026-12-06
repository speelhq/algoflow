// The `delete` block definition: `del nums[i]` removes the item at a position of a list, found by
// its target's `locate`, with the `remove` of the place it leaves; its slot doesn't bind.
import { createNodeId } from "@/lang/id";
import { getListItems } from "@/runtime/access";
import { defineStmt } from "./types";
import { createEmptyDraft } from "./draft";

export const deleteStmt = defineStmt<"delete">({
  key: "delete",
  category: "list",
  // Its target is an item, so validation refuses a variable (`blocks.md`, Slots).
  slots: [{ name: "target", role: "target", hint: "item", item: true }],
  create: () => ({ id: createNodeId(), type: "delete", target: createEmptyDraft() }),
  *run(block, ctx) {
    const ref = yield* ctx.locate(block.target, block.id);
    // Validation refuses a variable in the slot (E_NOT_ITEM).
    if (!("index" in ref)) throw new Error("del removes only an item");
    const items = getListItems(ctx.heap, ref.heap);
    const [value] = items.splice(ref.index, 1);
    if (!value) throw new Error(`no item at ${ref.index}`);
    yield { type: "remove", nodeId: block.id, ref, value };
    return undefined;
  },
  python: (block, ctx) => [`del ${ctx.expr(block.target)}`],
  notation: () => "del {target}",
  lines: [{ label: "label", notation: "{target}" }],
});
