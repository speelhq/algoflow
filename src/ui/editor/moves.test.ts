// Where a dragged statement lands, which connectors accept it, and refused drops.
import { describe, expect, it } from "vitest";
import { ast } from "@/blocks/testing";
import { emit } from "@/python/emit";
import { accepts, findRefusal, moveTarget, tryMove } from "./moves";

const { assign, num, print, v, while_, brk, if_, program } = ast;
const code = (p: ReturnType<typeof program>) => emit(p, {}).code.trim().split("\n");

describe("moves", () => {
  it("a place after the statement in its own region counts after its removal", () => {
    const a = print(num(1));
    const b = print(num(2));
    const c = print(num(3));
    const p = program([a, b, c]);
    expect(moveTarget(p, a.id, { parent: "main", slot: "main", index: 3 })).toEqual({
      parent: "main",
      slot: "main",
      index: 2,
    });
    expect(moveTarget(p, c.id, { parent: "main", slot: "main", index: 0 }).index).toBe(0);
    const moved = tryMove(p, a.id, { parent: "main", slot: "main", index: 3 });
    expect("program" in moved && code(moved.program)).toEqual(["print(2)", "print(3)", "print(1)"]);
  });

  it("a statement moves across regions", () => {
    const out = print(v("x"));
    const loop = while_(v("x"), []);
    const p = program([assign("x", num(1)), loop, out]);
    const moved = tryMove(p, out.id, { parent: loop.id, slot: "body", index: 0 });
    expect("program" in moved && code(moved.program)).toEqual([
      "x = 1",
      "while x:",
      "    print(x)",
    ]);
  });

  it("the connectors inside the dragged statement accept no drop", () => {
    const inner = print(num(1));
    const branch = if_(v("c"), [inner]);
    const loop = while_(v("c"), [branch]);
    const p = program([loop]);
    expect(accepts(p, loop.id, { parent: loop.id, slot: "body", index: 0 })).toBe(false);
    expect(accepts(p, loop.id, { parent: branch.id, slot: "then", index: 0 })).toBe(false);
    expect(accepts(p, loop.id, { parent: "main", slot: "main", index: 1 })).toBe(true);
    expect(accepts(p, inner.id, { parent: loop.id, slot: "body", index: 0 })).toBe(true);
  });

  it("a drop that takes break out of its loop is refused with the message", () => {
    const stop = brk();
    const loop = while_(v("c"), [stop]);
    const p = program([assign("c", num(1)), loop]);
    expect(tryMove(p, stop.id, { parent: "main", slot: "main", index: 0 })).toEqual({
      refused: "This block only works inside a loop",
    });
    expect("program" in tryMove(p, stop.id, { parent: loop.id, slot: "body", index: 1 })).toBe(
      true,
    );
  });

  it("names the refusal of a place without moving the statement", () => {
    const stop = brk();
    const loop = while_(v("c"), [stop]);
    const p = program([assign("c", num(1)), loop]);
    expect(findRefusal(p, stop.id, { parent: "main", slot: "main", index: 0 })).toBe(
      "This block only works inside a loop",
    );
    expect(findRefusal(p, stop.id, { parent: loop.id, slot: "body", index: 0 })).toBeUndefined();
  });

  it("a drop that takes a break held in a moved if out of its loop is refused", () => {
    const branch = if_(v("c"), [brk()]);
    const loop = while_(v("c"), [branch]);
    const p = program([assign("c", num(1)), loop]);
    expect(tryMove(p, branch.id, { parent: "main", slot: "main", index: 0 })).toEqual({
      refused: "This block only works inside a loop",
    });
    // A loop that holds the break takes it along.
    const outer = while_(v("c"), [loop]);
    const q = program([assign("c", num(1)), outer]);
    expect("program" in tryMove(q, loop.id, { parent: "main", slot: "main", index: 0 })).toBe(true);
  });

  it("a drop of a break already outside every loop to another such place is no new error", () => {
    const stray = brk();
    const p = program([stray, print(num(1))]);
    const moved = tryMove(p, stray.id, { parent: "main", slot: "main", index: 2 });
    expect("program" in moved && code(moved.program)).toEqual(["print(1)", "break"]);
  });
});
