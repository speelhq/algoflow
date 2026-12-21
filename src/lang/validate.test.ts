// Every validation code has a failing and a passing case; scope.
import { describe, expect, it } from "vitest";
import { ast, runAll } from "@/blocks/testing";
import { isParseError, parse } from "@/python/parse";
import type { Diagnostic, Program, Stmt } from "./types";
import { findPlacementError, refusedDefinitions, validate } from "./validate";

const {
  draft,
  assign,
  print,
  num,
  bin,
  v,
  if_,
  each,
  range,
  while_,
  brk,
  cont,
  ret,
  call,
  exprStmt,
  empty,
  bool,
  program,
} = ast;

const codes = (p: Program) => validate(p).map((d) => d.code);
const createProgramWithInput = (main: Stmt[]) =>
  program(main, { inputs: [{ name: "c", kind: "number" }] });

describe("validate (language.md, Validation)", () => {
  it("returns no diagnostics for a well-formed program", () => {
    expect(validate(program([assign("x", num(1)), print(bin("+", v("x"), num(1)))]))).toEqual([]);
  });

  it("E_UNDEFINED: a name that is not visible", () => {
    const read = v("x");
    expect(validate(program([print(bin("+", read, num(1)))]))).toEqual([
      { nodeId: read.id, code: "E_UNDEFINED", params: { name: "x" } },
    ]);
    expect(codes(program([assign("x", num(1)), print(v("x"))]))).toEqual([]);
    expect(codes(program([assign("x", bin("+", v("x"), num(1)))]))).toEqual(["E_UNDEFINED"]);
  });

  it("E_DECLARE_FIRST: first assigned inside a compound statement and read after it", () => {
    const branch = if_(v("c"), [assign("x", num(1))]);
    const read = v("x");
    const use = print(read);
    expect(validate(createProgramWithInput([branch, use]))).toEqual([
      { nodeId: read.id, code: "E_DECLARE_FIRST", params: { name: "x" } },
    ]);
    expect(codes(createProgramWithInput([assign("x", num(0)), branch, use]))).toEqual([]);
    const loop = each("i", range(num(3)), [assign("y", v("i"))]);
    expect(codes(program([loop, print(v("y"))]))).toEqual(["E_DECLARE_FIRST"]);
  });

  it("E_DECLARE_FIRST: no read after an if that assigns the name on every path", () => {
    const score = assign("score", num(72));
    const cond = bin(">=", v("score"), num(60));
    const both = if_(
      cond,
      [assign("result", ast.str("pass"))],
      [assign("result", ast.str("fail"))],
    );
    expect(codes(program([score, both, print(v("result"))]))).toEqual([]);
    // A branch nested in each region assigns the name on every path too.
    const nested = if_(
      v("c"),
      [if_(v("c"), [assign("x", num(1))], [assign("x", num(2))])],
      [assign("x", num(3))],
    );
    expect(codes(createProgramWithInput([nested, print(v("x"))]))).toEqual([]);
  });

  it("E_DECLARE_FIRST: a region that ends in a jump needn't assign the name", () => {
    const branch = if_(v("c"), [assign("result", num(1))], [ret()]);
    const body = [branch, print(v("result"))];
    const fn = { id: "fun000000001", name: "f", params: ["c"], body };
    expect(codes(program([], { functions: [fn] }))).toEqual([]);
    // In a loop, a `break` ends its region in a jump.
    const inLoop = while_(bool(true), [if_(v("c"), [assign("x", num(1))], [brk()]), print(v("x"))]);
    expect(codes(createProgramWithInput([inLoop]))).toEqual([]);
  });

  it("E_DECLARE_FIRST: an if without else, or a loop, assigns the name on some paths only", () => {
    const thenOnly = if_(v("c"), [assign("x", num(1))]);
    expect(codes(createProgramWithInput([thenOnly, print(v("x"))]))).toEqual(["E_DECLARE_FIRST"]);
    const loop = each("i", range(v("c")), [assign("last", v("i"))]);
    expect(codes(createProgramWithInput([loop, print(v("last"))]))).toEqual(["E_DECLARE_FIRST"]);
    const whileLoop = while_(bool(false), [assign("y", num(1))]);
    expect(codes(createProgramWithInput([whileLoop, print(v("y"))]))).toEqual(["E_DECLARE_FIRST"]);
    // A loop around an if that assigns the name on every path still assigns it on some paths only.
    const around = each("i", range(v("c")), [
      if_(v("c"), [assign("z", num(1))], [assign("z", num(2))]),
    ]);
    expect(codes(createProgramWithInput([around, print(v("z"))]))).toEqual(["E_DECLARE_FIRST"]);
  });

  it("E_DECLARE_FIRST: no read after a later if that assigns the name on every path", () => {
    const some = if_(v("c"), [assign("x", num(1))]);
    const every = if_(v("c"), [assign("x", num(2))], [assign("x", num(3))]);
    const use = print(v("x"));
    // The if that assigns the name on every path makes it visible after it.
    expect(codes(createProgramWithInput([some, every, use]))).toEqual([]);
    expect(codes(createProgramWithInput([some, use, every]))).toEqual(["E_DECLARE_FIRST"]);
  });

  it("E_DECLARE_FIRST: a name assigned two compound statements deep", () => {
    const outer = if_(v("c"), [if_(v("c"), [assign("x", num(1))])]);
    expect(codes(createProgramWithInput([outer, print(v("x"))]))).toEqual(["E_DECLARE_FIRST"]);
    const nested = each("i", range(num(2)), [if_(v("c"), [assign("z", num(1))]), print(v("z"))]);
    expect(codes(createProgramWithInput([nested]))).toEqual(["E_DECLARE_FIRST"]);
  });

  it("E_UNDEFINED: the else region reads a name that only the then region assigns", () => {
    const read = v("x");
    const branch = if_(v("c"), [assign("x", num(1))], [print(read)]);
    expect(validate(createProgramWithInput([branch]))).toEqual([
      { nodeId: read.id, code: "E_UNDEFINED", params: { name: "x" } },
    ]);
    const inLoop = v("last");
    const even = bin("==", bin("%", v("i"), num(2)), num(0));
    const loop = each("i", range(num(5)), [if_(even, [assign("last", v("i"))], [print(inLoop)])]);
    expect(validate(program([loop]))).toEqual([
      { nodeId: inLoop.id, code: "E_UNDEFINED", params: { name: "last" } },
    ]);
  });

  it("E_DUPLICATE_NAME: a variable may not shadow a function or a builtin; params are unique", () => {
    const fn = { id: "f0000000000f", name: "count", params: ["a", "a"], body: [] };
    const count = v("count");
    expect(validate(program([ast.assignTo(count, num(0))], { functions: [fn] }))).toEqual([
      { nodeId: fn.id, code: "E_DUPLICATE_NAME", params: { name: "a" } },
      { nodeId: count.id, code: "E_DUPLICATE_NAME", params: { name: "count" } },
    ]);
    const shadow = { id: "f0000000000g", name: "randint", params: [], body: [] };
    expect(codes(program([], { functions: [shadow] }))).toEqual(["E_DUPLICATE_NAME"]);
    expect(codes(program([each("randint", range(num(1)), [])]))).toEqual(["E_DUPLICATE_NAME"]);
  });

  it("E_LOOP_VARIABLE_OUTSIDE: a loop's variable read outside its loop", () => {
    const read = v("i");
    const after = print(read);
    expect(validate(program([each("i", range(num(3)), []), after]))).toEqual([
      { nodeId: read.id, code: "E_LOOP_VARIABLE_OUTSIDE", params: { name: "i" } },
    ]);
    expect(codes(program([each("i", range(num(3)), [print(v("i"))])]))).toEqual([]);
    expect(codes(program([print(v("i")), each("i", range(num(3)), [])]))).toEqual([
      "E_LOOP_VARIABLE_OUTSIDE",
    ]);
    // A loop's variable is never first declared inside a compound statement (E_DECLARE_FIRST).
    const held = createProgramWithInput([if_(v("c"), [each("i", range(num(3)), [])]), after]);
    expect(codes(held)).toEqual(["E_LOOP_VARIABLE_OUTSIDE"]);
    // An assignment of the loop's name inside an if reports E_DUPLICATE_NAME, and the read after
    // gets no E_DECLARE_FIRST, because a value before the if needs one more variable of the
    // loop's name.
    const taken = if_(v("c"), [assign("i", num(0))]);
    const both = createProgramWithInput([taken, each("i", range(num(3)), []), after]);
    expect(codes(both)).toEqual(["E_DUPLICATE_NAME", "E_LOOP_VARIABLE_OUTSIDE"]);
    // A function doesn't see main's loops, so its read of their name has no variable.
    const fn = { id: "f0000000000f", name: "f", params: [], body: [ret(v("i"))] };
    expect(codes(program([each("i", range(num(3)), [])], { functions: [fn] }))).toEqual([
      "E_UNDEFINED",
    ]);
  });

  it("a while body cannot define its condition", () => {
    expect(codes(program([while_(v("k"), [assign("k", num(0))])]))).toEqual(["E_UNDEFINED"]);
  });

  it("no other variable of a routine takes the name of one of its loop variables", () => {
    const loop = () => each("i", range(num(3)), [assign("i", bin("+", v("i"), num(1)))]);
    expect(codes(program([loop()]))).toEqual([]);
    expect(codes(program([assign("i", num(0)), loop()]))).toEqual(["E_DUPLICATE_NAME"]);
    expect(codes(program([loop(), assign("i", num(0))]))).toEqual(["E_DUPLICATE_NAME"]);
    const fn = { id: "f0000000000f", name: "f", params: ["i"], body: [loop()] };
    expect(codes(program([], { functions: [fn] }))).toEqual(["E_DUPLICATE_NAME"]);
    expect(codes(program([each("i", range(num(3)), []), each("i", range(num(3)), [])]))).toEqual(
      [],
    );
    // A loop's variable takes no input's name, nor the name of a loop around it.
    const input = program([each("n", range(num(3)), [])], {
      inputs: [{ name: "n", kind: "number" }],
    });
    expect(codes(input)).toEqual(["E_DUPLICATE_NAME"]);
    expect(codes(program([each("i", range(num(3)), [each("i", range(num(2)), [])])]))).toEqual([
      "E_DUPLICATE_NAME",
    ]);
  });

  it("E_DUPLICATE_NAME: a function that takes a loop variable's name reports it, and the loop doesn't", () => {
    const fn = { id: "f0000000000f", name: "i", params: [], body: [] };
    const inMain = program([each("i", range(num(3)), [])], { functions: [fn] });
    expect(validate(inMain)).toEqual([
      { nodeId: fn.id, code: "E_DUPLICATE_NAME", params: { name: "i" } },
    ]);
    // No call can name the function, as with any function whose name a diagnostic refuses.
    expect(refusedDefinitions(inMain).has(fn.id)).toBe(true);
    const other = {
      id: "f0000000000g",
      name: "g",
      params: [],
      body: [each("i", range(num(3)), [])],
    };
    expect(validate(program([], { functions: [fn, other] }))).toEqual([
      { nodeId: fn.id, code: "E_DUPLICATE_NAME", params: { name: "i" } },
    ]);
    expect(codes(program([each("j", range(num(3)), [])], { functions: [fn] }))).toEqual([]);
  });

  it("functions see only their parameters and body", () => {
    const fn = {
      id: "f0000000000f",
      name: "twice",
      params: ["x"],
      body: [ret(bin("*", v("x"), num(2)))],
    };
    expect(codes(program([assign("g", num(1))], { functions: [fn] }))).toEqual([]);
    const leaky = { ...fn, id: "f0000000000g", name: "leak", body: [ret(v("g"))] };
    expect(codes(program([assign("g", num(1))], { functions: [leaky] }))).toEqual(["E_UNDEFINED"]);
  });

  it("E_BAD_NAME: the name pattern, the reserved words", () => {
    for (const bad of ["Foo", "2x", "for", "len", "my-var"]) {
      expect(codes(program([assign(bad, num(1))])), bad).toContain("E_BAD_NAME");
      expect(codes(program([each(bad, range(num(1)), [])])), bad).toContain("E_BAD_NAME");
    }
    const bad = v("myTotal");
    expect(validate(program([ast.assignTo(bad, num(1))]))).toEqual([
      { nodeId: bad.id, code: "E_BAD_NAME", params: { name: "myTotal" } },
    ]);
    expect(codes(program([assign("total_2", num(1))]))).toEqual([]);
    const fn = { id: "f0000000000f", name: "Twice", params: [], body: [] };
    const p = program([], { functions: [fn] });
    expect(validate(p)).toEqual([{ nodeId: fn.id, code: "E_BAD_NAME", params: { name: "Twice" } }]);
    // Validation is memoized per Program object (edits are pure): validate a new object.
    expect(validate({ ...p, functions: [{ ...fn, name: "twice" }] })).toEqual([]);
  });

  it("E_DUPLICATE_NAME: functions and inputs share one namespace", () => {
    const a = { id: "f0000000000a", name: "f", params: [], body: [] };
    const b = { id: "f0000000000b", name: "f", params: [], body: [] };
    expect(validate(program([], { functions: [a, b] }))).toEqual([
      { nodeId: b.id, code: "E_DUPLICATE_NAME", params: { name: "f" } },
    ]);
    expect(
      codes(
        program([], { functions: [{ ...a, name: "n" }], inputs: [{ name: "n", kind: "number" }] }),
      ),
    ).toEqual(["E_DUPLICATE_NAME"]);
    expect(codes(program([], { functions: [a, { ...b, name: "g" }] }))).toEqual([]);
  });

  it("E_BREAK_OUTSIDE: break or continue outside a loop", () => {
    const stray = brk();
    expect(validate(program([stray]))).toEqual([
      { nodeId: stray.id, code: "E_BREAK_OUTSIDE", params: {} },
    ]);
    expect(codes(createProgramWithInput([if_(v("c"), [cont()])]))).toEqual(["E_BREAK_OUTSIDE"]);
    expect(
      codes(createProgramWithInput([each("i", range(num(3)), [if_(v("c"), [brk()]), cont()])])),
    ).toEqual([]);
  });

  it("E_RETURN_OUTSIDE: return in main", () => {
    const stray = ret(num(1));
    expect(validate(program([stray]))).toEqual([
      { nodeId: stray.id, code: "E_RETURN_OUTSIDE", params: {} },
    ]);
    expect(
      codes(
        program([], { functions: [{ id: "f0000000000f", name: "f", params: [], body: [ret()] }] }),
      ),
    ).toEqual([]);
  });

  it("E_ARITY: builtins and user functions", () => {
    const short = call("min", num(1));
    expect(validate(program([assign("m", short)]))).toEqual([
      { nodeId: short.id, code: "E_ARITY", params: { name: "min", expected: 2, got: 1 } },
    ]);
    const fn = { id: "f0000000000f", name: "f", params: ["a", "b"], body: [] };
    expect(codes(program([exprStmt(call("f", num(1)))], { functions: [fn] }))).toEqual(["E_ARITY"]);
    expect(codes(program([exprStmt(call("f", num(1), num(2)))], { functions: [fn] }))).toEqual([]);
    // A builtin with no argument fails once, by its parameters, as one with too few does.
    expect(codes(program([exprStmt(call("abs"))]))).toEqual(["E_ARITY"]);
  });

  it("E_UNKNOWN_CALL: unknown function", () => {
    const unknown = call("nope", num(1));
    expect(validate(program([exprStmt(unknown)]))).toEqual([
      { nodeId: unknown.id, code: "E_UNKNOWN_CALL", params: { name: "nope" } },
    ]);
    expect(codes(program([exprStmt(call("abs", num(1)))]))).toEqual([]);
    const fn = { id: "f0000000000f", name: "f", params: [], body: [] };
    expect(codes(program([exprStmt(call("f"))], { functions: [fn] }))).toEqual([]);
  });

  it("E_UNKNOWN_CALL: a parsed call of a name the program doesn't define", () => {
    const parsed = parse("nope(1)");
    if (isParseError(parsed)) throw new Error("nope(1) parses");
    expect(codes(program([exprStmt(parsed)]))).toEqual(["E_UNKNOWN_CALL"]);
  });

  it("E_EMPTY_SLOT: a draft with no text, at the draft, naming no slot", () => {
    const hole = empty();
    expect(validate(program([assign("x", hole)]))).toEqual([
      { nodeId: hole.id, code: "E_EMPTY_SLOT", params: {} },
    ]);
    expect(codes(program([if_(empty(), [])]))).toEqual(["E_EMPTY_SLOT"]);
    expect(codes(program([ast.eachTo(empty(), range(num(1)), [])]))).toContain("E_EMPTY_SLOT");
    const unset = empty();
    expect(validate(program([ast.assignTo(unset, num(1))]))).toEqual([
      { nodeId: unset.id, code: "E_EMPTY_SLOT", params: {} },
    ]);
    expect(codes(program([print(num(1), empty())]))).toEqual(["E_EMPTY_SLOT"]);
    expect(codes(program([assign("x", bin("+", num(1), num(2))), print()]))).toEqual([]);
  });

  it("a draft whose text doesn't parse: the parser's error at the draft, with its position", () => {
    const typed = draft("1 +");
    expect(validate(program([assign("x", typed)]))).toEqual([
      { nodeId: typed.id, code: "E_PARSE_SYNTAX", params: { position: 3 } },
    ]);
    const chained = draft("a < b < c");
    expect(validate(program([if_(chained, [])]))).toEqual([
      { nodeId: chained.id, code: "E_PARSE_CHAIN", params: { position: 6 } },
    ]);
    const method = draft("xs.frobnicate()");
    expect(validate(program([exprStmt(method)]))).toEqual([
      {
        nodeId: method.id,
        code: "E_UNKNOWN_CALL",
        params: { name: "frobnicate", position: 3 },
      },
    ]);
    // An `exprs` slot's text is its values separated by commas.
    const values = draft("1, (");
    expect(validate(program([print(values)]))).toEqual([
      { nodeId: values.id, code: "E_PARSE_SYNTAX", params: { position: 4 } },
    ]);
  });

  it("reports each draft in the receiver and the arguments of the method whose lines a statement shows", () => {
    const list = empty();
    const value = draft("1 +");
    const stmt = exprStmt(ast.method(list, "append", value));
    expect(validate(createProgramWithInput([stmt]))).toEqual([
      { nodeId: list.id, code: "E_EMPTY_SLOT", params: {} },
      { nodeId: value.id, code: "E_PARSE_SYNTAX", params: { position: 3 } },
    ]);
  });

  it("E_ARITY: a method passed another number of arguments than its parameters take", () => {
    const short = ast.method(ast.v("nums"), "insert", num(5));
    const inputs = [{ name: "nums", kind: "list" as const }];
    expect(validate(program([exprStmt(short)], { inputs }))).toEqual([
      { nodeId: short.id, code: "E_ARITY", params: { name: "insert", expected: 2, got: 1 } },
    ]);
  });

  it("E_NOT_TARGET: a draft in a target slot whose text parses", () => {
    const sum = draft("a + 1");
    expect(validate(program([ast.assignTo(sum, num(2))]))).toEqual([
      { nodeId: sum.id, code: "E_NOT_TARGET", params: {} },
    ]);
  });

  it("a bound variable is declared, not read; an item's list and position are read", () => {
    expect(codes(program([assign("x", num(1))]))).toEqual([]);
    const xs = v("xs");
    const i = v("i");
    expect(validate(program([ast.assignTo(ast.item(xs, i), num(1))]))).toEqual([
      { nodeId: xs.id, code: "E_UNDEFINED", params: { name: "xs" } },
      { nodeId: i.id, code: "E_UNDEFINED", params: { name: "i" } },
    ]);
  });

  it("a target of a slot that does not bind reads its variable (swap)", () => {
    const x = v("x");
    expect(validate(program([assign("y", num(1)), ast.swap(x, v("y"))]))).toEqual([
      { nodeId: x.id, code: "E_UNDEFINED", params: { name: "x" } },
    ]);
  });

  it("E_DUPLICATE_ID: the second occurrence of an id is reported", () => {
    const a = assign("x", num(1));
    const b = { ...assign("y", num(2)), id: a.id };
    expect(validate(program([a, b]))).toEqual([
      { nodeId: a.id, code: "E_DUPLICATE_ID", params: {} },
    ]);
  });

  it("reports several problems in traversal order", () => {
    const p = program([print(v("x")), brk(), assign("2bad", bool(true))]);
    const result: Diagnostic[] = validate(p);
    expect(result.map((d) => d.code)).toEqual(["E_UNDEFINED", "E_BREAK_OUTSIDE", "E_BAD_NAME"]);
  });

  it("a statement's caption changes neither validation nor execution", () => {
    const steps = [assign("x", num(1)), print(v("x")), print(v("y"))];
    const captioned = steps.map((stmt) => ({ ...stmt, caption: "a step" }));
    expect(validate(program(captioned))).toEqual(validate(program(steps)));
    expect(validate(program(steps))).not.toEqual([]);
    const runs = (stmts: Stmt[]) => runAll(program(stmts.slice(0, 2)));
    expect(runs(captioned).events).toEqual(runs(steps).events);
    expect(runs(captioned).stdout).toEqual(["1"]);
  });
});

describe("findPlacementError (language.md, Validation)", () => {
  const main = (index: number) => ({ parent: "main", slot: "main", index }) as const;

  it("gives the diagnostic of a break, a continue, or a return that can't stand at a place", () => {
    const loop = while_(bool(true), []);
    const fn = { id: "fun000000001", name: "f", params: [], body: [] };
    const p = program([loop], { functions: [fn] });
    const stop = brk();
    expect(findPlacementError(p, [stop], main(0))).toEqual({
      nodeId: stop.id,
      code: "E_BREAK_OUTSIDE",
      params: {},
    });
    expect(findPlacementError(p, [cont()], { parent: loop.id, slot: "body", index: 0 })).toBe(
      undefined,
    );
    const back = ret();
    expect(findPlacementError(p, [back], main(1))?.code).toBe("E_RETURN_OUTSIDE");
    expect(findPlacementError(p, [back], { parent: fn.id, slot: "body", index: 0 })).toBe(
      undefined,
    );
  });

  it("reads the statements inside the run, and the loops among them", () => {
    const p = program([while_(bool(true), [])]);
    const inner = brk();
    // An if that holds a break can't leave every loop; a loop that holds one can.
    expect(findPlacementError(p, [print(num(1)), if_(bool(true), [inner])], main(0))?.nodeId).toBe(
      inner.id,
    );
    expect(findPlacementError(p, [while_(bool(true), [if_(bool(true), [brk()])])], main(0))).toBe(
      undefined,
    );
  });

  it("leaves out a diagnostic that the statement already gives where the program holds it", () => {
    const stray = brk();
    const inner = brk();
    const branch = if_(bool(true), [stray, inner]);
    const loop = while_(bool(true), [inner]);
    const p = program([if_(bool(true), [stray]), loop]);
    expect(findPlacementError(p, [stray], main(2))).toBe(undefined);
    // The break that the loop holds would add one, though the stray break already gives one.
    expect(findPlacementError(p, [branch], main(0))?.nodeId).toBe(inner.id);
  });

  it("gives the code that validate() gives once the run stands there", () => {
    for (const stmt of [brk(), cont(), ret(), print(num(1))]) {
      const at = findPlacementError(program([]), [stmt], main(0));
      expect(at === undefined ? [] : [at]).toEqual(validate(program([stmt])));
    }
  });
});
