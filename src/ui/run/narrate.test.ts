// One sentence per event; a statement and a comparison as the chart writes them,
// with the values of the moment; a diamond's question and its answer; values as the blocks write
// them; a block with a caption by its statement; a location as the blocks write it, by the variable that
// holds it. Its code apart from its words.
import { describe, expect, it } from "vitest";
import { t, tParts } from "@/i18n/t";
import { toValue } from "@/lang/data";
import type { Data, Heap, Program } from "@/lang/types";
import { ast, createTestId, createProgramWithInputs } from "@/blocks/testing";
import { run } from "@/runtime/run";
import type { Event } from "@/runtime/types";
import { isDone } from "@/runtime/outcome";
import { createSteps } from "@/store/steps";
import {
  narrate,
  narrateDifference,
  narrateEnd,
  narratePosition,
  type Narration,
  type Position,
} from "./narrate";

const {
  assign,
  num,
  float,
  str,
  bool,
  none,
  bin,
  not,
  v,
  print,
  each,
  range,
  while_,
  if_,
  program,
} = ast;
const { brk, exprStmt, call, item, ret, swap } = ast;

const say = (n: Narration) => t(n.key, n.params);

/**
 * The narration of the step that holds the `nth` event of `type`, with the state at the step's end
 * and `pass` as the driver's.
 */
function getNthNarration(
  p: Program,
  type: Event["type"],
  nth = 1,
  inputs: Record<string, Data> = {},
  pass: number | null = nth,
): Narration {
  const runner = run(p, inputs, 1);
  const steps = createSteps(runner, p);
  let seen = 0;
  for (;;) {
    const next = steps.next();
    if (isDone(next)) throw new Error(`no ${type} #${nth}`);
    seen += next.events.filter((event) => event.type === type).length;
    if (seen >= nth) {
      const state = runner.state();
      const ctx = { program: p, state, frame: state.frames.length - 1, pass, node: next.node };
      return narrate(next.events, ctx);
    }
  }
}

/** Runs to the step that holds the `nth` event of `type` and narrates it. */
function narrateNth(p: Program, type: Event["type"], nth = 1, inputs: Record<string, Data> = {}) {
  return say(getNthNarration(p, type, nth, inputs));
}

/** The pieces of a narration that are code. */
const codeTexts = (n: Narration) =>
  tParts(n.key, n.params)
    .filter((part) => part.code)
    .map((part) => part.text);

describe("narrate", () => {
  it("a step with no event but its visit and reads: `Running` and its chart node's notation", () => {
    const p = program([each("i", range(num(1)), [ast.cont()]), each("j", range(num(1)), [brk()])]);
    expect(narrateNth(p, "visit", 3)).toBe("Running continue");
    expect(narrateNth(p, "visit", 7)).toBe("Running break");
  });

  it("a block with a caption is narrated by its statement, not its caption", () => {
    const captioned = { ...brk(), caption: "stop here" };
    expect(narrateNth(program([each("i", range(num(1)), [captioned])]), "visit", 3)).toBe(
      "Running break",
    );
  });

  it("a diamond's step is its question with the values, and its answer", () => {
    const p = program([
      assign("n", num(4)),
      if_(bin(">", bin("+", v("n"), num(1)), num(3)), []),
      if_(bin("==", v("n"), num(5)), []),
    ]);
    expect(narrateNth(p, "compare", 1)).toBe("4 + 1 > 3 ? Yes");
    expect(narrateNth(p, "compare", 2)).toBe("4 == 5 ? No");
  });

  it("FizzBuzz at i = 3 writes its operations as the chart does", () => {
    const p = program([
      assign("i", num(3)),
      if_(bin("==", bin("%", v("i"), num(15)), num(0)), []),
      if_(bin("==", bin("%", bin("+", v("i"), num(1)), num(2)), num(0)), []),
    ]);
    expect(narrateNth(p, "compare", 1)).toBe("3 % 15 == 0 ? No");
    expect(narrateNth(p, "compare", 2)).toBe("(3 + 1) % 2 == 0 ? Yes");
  });

  it("a step whose last event is a comparison inside a condition or a box says its value", () => {
    const both = bin("and", bin("<", v("a"), num(2)), bin("<", v("a"), num(9)));
    const p = program([assign("a", num(1)), if_(both, []), exprStmt(bin("!=", v("a"), num(1)))]);
    // The diamond's step ends in the compare of its whole condition.
    expect(narrateNth(p, "compare", 1)).toBe("1 < 2 and 1 < 9 ? Yes");
    expect(narrateNth(p, "compare", 4)).toBe("1 != 1 is False");
    const negated = program([assign("a", num(1)), while_(not(bin(">=", v("a"), num(1))), [])]);
    expect(narrateNth(negated, "compare", 1)).toBe("not 1 >= 1 ? No");
  });

  it("a condition that is one variable keeps its name; inside one it is a value", () => {
    const p = program([
      assign("found", bool(true)),
      assign("i", num(3)),
      if_(v("found"), []),
      while_(bin("and", not(v("found")), bin("<", v("i"), num(15))), []),
    ]);
    expect(narrateNth(p, "compare", 1)).toBe("found ? Yes");
    expect(narrateNth(p, "compare", 2)).toBe("not True and 3 < 15 ? No");
  });

  it("values are written as the blocks write them", () => {
    const p = program([
      assign("done", bool(true)),
      assign("name", str("Fizz")),
      if_(bin("==", v("done"), bool(false)), []),
      if_(bin("!=", v("name"), none()), []),
    ]);
    expect(narrateNth(p, "compare", 1)).toBe("True == False ? No");
    expect(narrateNth(p, "compare", 2)).toBe('"Fizz" != None ? Yes');
  });

  it("writes a list whole, because the narration wraps (pages.md, Values on one line)", () => {
    const p = program([assign("nums", ast.list(...[4, 9, 2, 7, 1, 8, 3].map((n) => num(n))))]);
    expect(narrateNth(p, "write")).toBe("nums is now [4, 9, 2, 7, 1, 8, 3]");
  });

  it("writes a list of a million items only up to 300 characters (pages.md, Values on one line)", () => {
    const p = program([assign("big", ast.range(num(1_000_000)))]);
    const said = narrateNth(p, "write");
    expect(said.startsWith("big is now [0, 1, 2, ")).toBe(true);
    expect(said).toHaveLength("big is now ".length + 300 + "…]".length);
  });

  it("a comparison writes each item that its step read as the value read; `in` keeps the list's name", () => {
    const sorting = createProgramWithInputs({ nums: [3, 1, 2], j: 0 }, [
      if_(bin(">", item(v("nums"), v("j")), item(v("nums"), bin("+", v("j"), num(1)))), []),
    ]);
    expect(narrateNth(sorting.program, "compare", 1, sorting.inputs)).toBe("3 > 1 ? Yes");
    const member = createProgramWithInputs({ nums: [4, 9, 5], x: 5 }, [
      if_(bin("in", v("x"), v("nums")), []),
    ]);
    expect(narrateNth(member.program, "compare", 1, member.inputs)).toBe("5 in nums ? Yes");
  });

  it("an `in` that compares one item keeps its text, the item first or the only one", () => {
    const first = createProgramWithInputs({ nums: [3, 1, 2], x: 3 }, [
      if_(bin("in", v("x"), v("nums")), []),
    ]);
    expect(narrateNth(first.program, "compare", 1, first.inputs)).toBe("3 in nums ? Yes");
    const only = createProgramWithInputs({ nums: [7], x: 5 }, [
      if_(bin("in", v("x"), v("nums")), []),
    ]);
    expect(narrateNth(only.program, "compare", 1, only.inputs)).toBe("5 in nums ? No");
  });

  it("a loop's check is its text with the values as a comparison writes them, and its answer", () => {
    const { program: p, inputs } = createProgramWithInputs({ n: 2 }, [
      each("i", range(num(1), bin("+", v("n"), num(1))), []),
    ]);
    expect(narrateNth(p, "next", 1, inputs)).toBe("next in range(1, 2 + 1) ? Yes");
    expect(narrateNth(p, "next", 3, inputs)).toBe("next in range(1, 2 + 1) ? No");
  });

  it("a take, a write, a print, a call, and a return", () => {
    const fn = {
      id: createTestId(),
      name: "f",
      params: ["x"],
      body: [ret(bin("*", v("x"), num(2)))],
    };
    const p = program(
      [
        each("i", range(num(3), num(5)), [assign("half", float(1.5)), print(str("Fizz"))]),
        exprStmt(call("f", num(2))),
      ],
      { functions: [fn] },
    );
    expect(narrateNth(p, "write", 1)).toBe("Pass 1: i is 3");
    expect(narrateNth(p, "write", 2)).toBe("half is now 1.5");
    expect(narrateNth(p, "print", 1)).toBe("Printed Fizz");
    expect(narrateNth(p, "call")).toBe("Calling f(2)");
    expect(narrateNth(p, "return")).toBe("f returned 4");
  });

  it("a take's target is written as a location, an item by the variable that holds it", () => {
    const { program: p, inputs } = createProgramWithInputs({ nums: [4, 9] }, [
      ast.eachTo(item(v("nums"), num(1)), range(num(7), num(9)), []),
    ]);
    expect(narrateNth(p, "write", 2, inputs)).toBe("Pass 2: nums[1] is 8");
  });

  it("two writes that exchange their places are a swap; any other last write is a write", () => {
    const exchange = createProgramWithInputs({ nums: [4, 9, 5] }, [
      swap(item(v("nums"), num(1)), item(v("nums"), num(2))),
    ]);
    expect(narrateNth(exchange.program, "write", 2, exchange.inputs)).toBe(
      "Swapped nums[1] and nums[2]",
    );
    const crossed = createProgramWithInputs({ i: 0, nums: [1, 9] }, [
      swap(v("i"), item(v("nums"), v("i"))),
    ]);
    expect(narrateNth(crossed.program, "write", 2, crossed.inputs)).toBe("nums[1] is now 0");
  });

  it("an item of a list that no variable of the frame references is one of `a list`", () => {
    const { program: p, inputs } = createProgramWithInputs({ grid: [[0, 7]] }, [
      ast.assignTo(item(item(v("grid"), num(0)), num(1)), num(5)),
    ]);
    // `grid` holds the inner list, which no variable references itself.
    expect(narrateNth(p, "write", 1, inputs)).toBe("a list[1] is now 5");
  });

  it("an insertion names the value and the new item's place (run.md, Narration)", () => {
    const heap: Heap = new Map();
    const nums = toValue([4, 9, 5, 7], heap);
    if (nums.t !== "list") throw new Error("nums is no list");
    const p = program([print(v("nums"))]);
    const state = { frames: [{ routine: "main", vars: new Map([["nums", nums]]) }], heap };
    const insert: Event = {
      type: "insert",
      nodeId: createTestId(),
      ref: { heap: nums.ref, index: 3 },
      value: { t: "int", v: 7 },
    };
    const ctx = { program: p, state, frame: 0, pass: null, node: 1 };
    expect(say(narrate([insert], ctx))).toBe("Added 7 at nums[3]");
  });

  it("the end of the run, an error, and the step Watch this case opens at", () => {
    expect(say(narrateEnd({ type: "done", events: 124, visits: 3 }, 124))).toBe(
      "Finished in 124 steps",
    );
    const error = { nodeId: "x", code: "E_INDEX" as const, params: { index: 5, length: 3 } };
    expect(say(narrateEnd({ type: "error", error, events: 8 }, 9))).toBe(
      "Item 5 does not exist (length 3)",
    );
    const value = { nodeId: "x", code: "E_VALUE" as const, params: { name: "abs", type: "str" } };
    expect(say(narrateEnd({ type: "error", error: value, events: 2 }, 3))).toBe(
      "abs cannot be used on str",
    );
    expect(say(narrateDifference({ step: 4, line: 1 }))).toBe("This printed line 1");
    expect(say(narrateDifference({ step: 9 }))).toBe("The run ended here");
  });

  it("the line says the error where the run stops on it, a difference at its step, then the end, else the event", () => {
    const p = program([print(str("a")), print(str("b"))]);
    const runner = run(p, {}, 1);
    const first = createSteps(runner, p).next();
    if (isDone(first)) throw new Error("no step");
    const state = runner.state();
    const done = { type: "done", events: 2, visits: 2 } as const;
    const error = {
      type: "error",
      error: { nodeId: "x", code: "E_INDEX", params: { index: 5, length: 3 } },
      events: 2,
    } as const;
    const narrateAt = (position: Partial<Position>) => {
      const line = narratePosition(
        {
          step: 1,
          total: 2,
          outcome: done,
          stepEvents: first.events,
          activeNode: first.node,
          state,
          frame: 0,
          pass: null,
          difference: null,
          ...position,
        },
        p,
      );
      return line && { text: say(line.narration), error: line.error };
    };
    expect(narrateAt({})).toEqual({ text: "Printed a", error: false });
    expect(narrateAt({ difference: { step: 1, line: 1 } })).toEqual({
      text: "This printed line 1",
      error: false,
    });
    expect(narrateAt({ step: 2 })).toEqual({ text: "Finished in 2 steps", error: false });
    expect(narrateAt({ step: 2, difference: { step: 2 } })).toEqual({
      text: "The run ended here",
      error: false,
    });
    expect(narrateAt({ step: 2, outcome: error, difference: { step: 2 } })).toEqual({
      text: "Item 5 does not exist (length 3)",
      error: true,
    });
    expect(narrateAt({ step: 0, stepEvents: [], activeNode: null, state: null })).toBeNull();
  });
});

describe("the narration's words and code (docs/design/README.md, Typefaces)", () => {
  it("draws a notation, a name, a location, and a value as code, and a pass and an answer as words", () => {
    const fn = {
      id: createTestId(),
      name: "f",
      params: ["x"],
      body: [ret(bin("*", v("x"), num(2)))],
    };
    const p = program(
      [
        assign("i", num(6)),
        if_(bin("==", v("i"), num(6)), []),
        exprStmt(bin("<", v("i"), num(9))),
        each("k", range(num(1), num(2)), [print(str("Fizz")), brk()]),
        exprStmt(call("f", num(2))),
      ],
      { functions: [fn] },
    );
    expect(codeTexts(getNthNarration(p, "write", 1))).toEqual(["i", "6"]);
    expect(codeTexts(getNthNarration(p, "compare", 1))).toEqual(["6 == 6"]);
    expect(codeTexts(getNthNarration(p, "compare", 2))).toEqual(["6 < 9", "True"]);
    expect(codeTexts(getNthNarration(p, "next", 1))).toEqual(["next in range(1, 2)"]);
    expect(codeTexts(getNthNarration(p, "write", 2))).toEqual(["k", "1"]);
    expect(codeTexts(getNthNarration(p, "print", 1))).toEqual(["Fizz"]);
    // A print with no arguments printed an empty line, which is still one piece of code.
    expect(codeTexts(getNthNarration(program([print()]), "print", 1))).toEqual([""]);
    expect(codeTexts(getNthNarration(p, "visit", 7))).toEqual(["break"]);
    // A call is one piece of code, its parentheses included.
    expect(codeTexts(getNthNarration(p, "call", 1))).toEqual(["f(2)"]);
    expect(codeTexts(getNthNarration(p, "return", 1))).toEqual(["f", "4"]);
  });

  it("draws a location by its variable's name as code, and `a list` in words before its position", () => {
    const exchange = createProgramWithInputs({ nums: [4, 9, 5] }, [
      swap(item(v("nums"), num(1)), item(v("nums"), num(2))),
    ]);
    expect(codeTexts(getNthNarration(exchange.program, "write", 2, exchange.inputs))).toEqual([
      "nums[1]",
      "nums[2]",
    ]);
    const nested = createProgramWithInputs({ grid: [[0, 7]] }, [
      ast.assignTo(item(item(v("grid"), num(0)), num(1)), num(5)),
    ]);
    const write = getNthNarration(nested.program, "write", 1, nested.inputs);
    expect(say(write)).toBe("a list[1] is now 5");
    expect(codeTexts(write)).toEqual(["[1]", "5"]);
    const swapped = createProgramWithInputs({ grid: [[0, 7]] }, [
      swap(item(item(v("grid"), num(0)), num(0)), item(item(v("grid"), num(0)), num(1))),
    ]);
    const exchanged = getNthNarration(swapped.program, "write", 2, swapped.inputs);
    expect(say(exchanged)).toBe("Swapped a list[0] and a list[1]");
    expect(codeTexts(exchanged)).toEqual(["[0]", "[1]"]);
  });

  it("draws the end, a difference, and an error's message as words throughout", () => {
    expect(codeTexts(narrateEnd({ type: "done", events: 124, visits: 3 }, 124))).toEqual([]);
    expect(codeTexts(narrateDifference({ step: 4, line: 2 }))).toEqual([]);
    const narration = narrateEnd(
      {
        type: "error",
        error: { code: "E_UNDEFINED", params: { name: "x" }, nodeId: "n" },
        events: 2,
      },
      3,
    );
    expect(say(narration)).toBe("Variable x has no value yet");
    expect(codeTexts(narration)).toEqual([]);
  });
});
