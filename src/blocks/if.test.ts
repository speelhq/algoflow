import { describe, expect, it } from "vitest";
import { emit } from "@/python/emit";
import { ifStmt } from "./if";
import { ast, eventTypes, runAll, varData, hints } from "./testing";
import { blockNotation } from "./registry";

const { if_, assign, print, num, str, bin, v, each, range, brk, program } = ast;
const lines = (main: Parameters<typeof program>[0]) =>
  emit(program(main), {}).code.trimEnd().split("\n");

describe("if (blocks.md)", () => {
  it("emits `if <cond>:` and `else:`; else omitted when empty; empty region → pass", () => {
    expect(
      lines([if_(bin("<", v("a"), v("b")), [assign("x", num(1))], [assign("x", num(2))])]),
    ).toEqual(["if a < b:", "    x = 1", "else:", "    x = 2"]);
    expect(lines([if_(v("ok"), [assign("x", num(1))])])).toEqual(["if ok:", "    x = 1"]);
    expect(lines([if_(v("ok"), [])])).toEqual(["if ok:", "    pass"]);
  });

  it("writes an else region that holds only an if as elif, and any other as else:", () => {
    const check = (d: number) => bin("==", bin("%", v("i"), num(d)), num(0));
    const chain = if_(
      check(15),
      [print(str("FizzBuzz"))],
      [if_(check(3), [print(str("Fizz"))], [if_(check(5), [print(str("Buzz"))], [print(v("i"))])])],
    );
    expect(lines([chain])).toEqual([
      "if i % 15 == 0:",
      '    print("FizzBuzz")',
      "elif i % 3 == 0:",
      '    print("Fizz")',
      "elif i % 5 == 0:",
      '    print("Buzz")',
      "else:",
      "    print(i)",
    ]);
    expect(lines([if_(v("a"), [], [if_(v("b"), [])])])).toEqual([
      "if a:",
      "    pass",
      "elif b:",
      "    pass",
    ]);
    expect(lines([if_(v("a"), [], [if_(v("b"), []), assign("x", num(1))])])).toEqual([
      "if a:",
      "    pass",
      "else:",
      "    if b:",
      "        pass",
      "    x = 1",
    ]);
  });

  it("compare event, then only the taken branch runs", () => {
    const stmt = if_(bin("<", num(1), num(2)), [assign("x", num(1))], [assign("x", num(2))]);
    const result = runAll(program([stmt]));
    expect(eventTypes(result.events)).toEqual(["enter", "compare", "enter", "write"]);
    expect(result.events[1]).toMatchObject({
      type: "compare",
      result: true,
    });
    expect(varData(result, "x")).toBe(1);
  });

  it("a condition that is no comparison ends in a compare of its own", () => {
    const cond = v("ok");
    const result = runAll(program([assign("ok", num(0)), if_(cond, [])]));
    expect(eventTypes(result.events)).toEqual(["enter", "write", "enter", "compare"]);
    expect(result.events[3]).toEqual({ type: "compare", nodeId: cond.id, result: false });
  });

  it("a false condition runs else (truthiness)", () => {
    const result = runAll(program([if_(num(0), [assign("x", num(1))], [assign("x", num(2))])]));
    expect(varData(result, "x")).toBe(2);
  });

  it("break inside an if leaves the enclosing loop", () => {
    const loop = each("i", range(num(10)), [
      if_(bin("==", v("i"), num(2)), [brk()]),
      assign("last", v("i")),
    ]);
    const result = runAll(program([assign("last", num(-1)), loop]));
    expect(varData(result, "last")).toBe(1);
    expect(result.done).toMatchObject({ type: "done", loops: 3 });
  });

  it("a branch with `then` as Yes and `else` as No", () => {
    expect(ifStmt.chart).toEqual({ branch: { cond: "cond", yes: "then", no: "else" } });
  });
});

describe("notation (blocks.md, Notation)", () => {
  it("declares the hint of each slot of its table", () => {
    expect(hints("if")).toEqual(["condition"]);
  });

  it("writes the notation of its table", () => {
    expect(blockNotation(if_(v("ok"), []))).toBe("{cond}");
  });
});
