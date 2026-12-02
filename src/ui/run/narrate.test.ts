// One sentence per event; a statement and a comparison as the chart writes them,
// with the values of the moment; a diamond's question and its answer; values as the blocks write
// them; a block with a caption by its statement; a location as the blocks write it, by the variable that
// holds it. Its code apart from its words.
import { describe, expect, it } from "vitest";
import { t, tParts } from "@/i18n/t";
import type { Data, Program } from "@/lang/types";
import { ast, createTestId, createProgramWithInputs } from "@/blocks/testing";
import { run } from "@/runtime/run";
import type { Event } from "@/runtime/types";
import type { Exchange } from "@/store/steps";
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
const { exprStmt, call, ret } = ast;

const say = (n: Narration) => t(n.key, n.params);

/** The narration of the `nth` event of `type`, with the state of that moment. */
function getNthNarration(
  p: Program,
  type: Event["type"],
  nth = 1,
  inputs: Record<string, Data> = {},
): Narration {
  const runner = run(p, inputs, 1);
  let seen = 0;
  for (;;) {
    const next = runner.next();
    if (next.type === "done" || next.type === "error") throw new Error(`no ${type} #${nth}`);
    if (next.type === type && (seen += 1) === nth) {
      const state = runner.state();
      return narrate(next, { program: p, state, frame: state.frames.length - 1, pass: nth });
    }
  }
}

/** Runs to the `nth` event of `type` and narrates it with the state of that moment. */
function narrateNth(p: Program, type: Event["type"], nth = 1, inputs: Record<string, Data> = {}) {
  return say(getNthNarration(p, type, nth, inputs));
}

/** The pieces of a narration that are code. */
const codeTexts = (n: Narration) =>
  tParts(n.key, n.params)
    .filter((part) => part.code)
    .map((part) => part.text);

describe("narrate", () => {
  it("enter: `Checking …` for a condition, `Running …` and the block's notation otherwise", () => {
    const check = if_(bin("==", bin("%", v("i"), num(3)), num(0)), []);
    const p = program([assign("i", num(6)), check, while_(bin(">", v("i"), num(9)), [])]);
    expect(narrateNth(p, "enter", 1)).toBe("Running i ← 6");
    expect(narrateNth(p, "enter", 2)).toBe("Checking i % 3 == 0");
    expect(narrateNth(p, "enter", 3)).toBe("Checking i > 9");
    // A loop over values is entered at its check.
    expect(narrateNth(program([each("i", range(num(1), num(3)), [])]), "enter")).toBe(
      "Checking next in range(1, 3)",
    );
  });

  it("enter: a block with a caption is narrated by its statement, not its caption", () => {
    const captioned = { ...assign("i", num(6)), caption: "start counting" };
    expect(narrateNth(program([captioned]), "enter")).toBe("Running i ← 6");
  });

  it("compare: a diamond's whole condition is its question with the values, and its answer", () => {
    const p = program([
      assign("n", num(4)),
      if_(bin(">", bin("+", v("n"), num(1)), num(3)), []),
      if_(bin("==", v("n"), num(5)), []),
    ]);
    expect(narrateNth(p, "compare", 1)).toBe("4 + 1 > 3 ? Yes");
    expect(narrateNth(p, "compare", 2)).toBe("4 == 5 ? No");
  });

  it("compare: FizzBuzz at i = 3 writes its operations as the chart does", () => {
    const p = program([
      assign("i", num(3)),
      if_(bin("==", bin("%", v("i"), num(15)), num(0)), []),
      if_(bin("==", bin("%", bin("+", v("i"), num(1)), num(2)), num(0)), []),
    ]);
    expect(narrateNth(p, "compare", 1)).toBe("3 % 15 == 0 ? No");
    expect(narrateNth(p, "compare", 2)).toBe("(3 + 1) % 2 == 0 ? Yes");
  });

  it("compare: any other comparison, such as a side of and, says its value as the blocks write it", () => {
    const both = bin("and", bin("<", v("a"), num(2)), bin("<", v("a"), num(9)));
    const p = program([
      assign("a", num(1)),
      if_(both, []),
      assign("ok", bin("!=", v("a"), num(1))),
    ]);
    expect(narrateNth(p, "compare", 1)).toBe("1 < 2 is True");
    expect(narrateNth(p, "compare", 3)).toBe("1 < 2 and 1 < 9 ? Yes");
    expect(narrateNth(p, "compare", 4)).toBe("1 != 1 is False");
    const negated = program([assign("a", num(1)), while_(not(bin(">=", v("a"), num(1))), [])]);
    expect(narrateNth(negated, "compare", 1)).toBe("1 >= 1 is True");
    expect(narrateNth(negated, "compare", 2)).toBe("not 1 >= 1 ? No");
  });

  it("compare: a condition that is one variable keeps its name; inside one it is a value", () => {
    const p = program([
      assign("found", bool(true)),
      assign("i", num(3)),
      if_(v("found"), []),
      while_(bin("and", not(v("found")), bin("<", v("i"), num(15))), []),
    ]);
    expect(narrateNth(p, "compare", 1)).toBe("found ? Yes");
    expect(narrateNth(p, "compare", 2)).toBe("not True and 3 < 15 ? No");
  });

  it("compare: values are written as the blocks write them", () => {
    const p = program([
      assign("done", bool(true)),
      assign("name", str("Fizz")),
      if_(bin("==", v("done"), bool(false)), []),
      if_(bin("!=", v("name"), none()), []),
    ]);
    expect(narrateNth(p, "compare", 1)).toBe("True == False ? No");
    expect(narrateNth(p, "compare", 2)).toBe('"Fizz" != None ? Yes');
  });

  it("write, loop, print, call, and return", () => {
    const fn = {
      id: createTestId(),
      name: "f",
      params: ["x"],
      body: [ret(bin("*", v("x"), num(2)))],
    };
    const p = program(
      [
        each("i", range(num(3), num(5)), [assign("half", float(1.5)), print(str("Fizz"))]),
        while_(bin("<", v("i"), num(5)), [assign("i", num(9))]),
        exprStmt(call("f", num(2))),
      ],
      { functions: [fn] },
    );
    expect(narrateNth(p, "loop", 1)).toBe("Pass 1: i is 3");
    expect(narrateNth(p, "write", 1)).toBe("half is now 1.5");
    expect(narrateNth(p, "print", 1)).toBe('Printed "Fizz"');
    expect(narrateNth(p, "loop", 3)).toBe("Pass 3"); // a while: no variable (the pass comes from the driver)
    expect(narrateNth(p, "call")).toBe("Calling f(2)");
    expect(narrateNth(p, "return")).toBe("f returned 4");
  });

  it("loop: a loop's target is written as a location, an item by the variable that holds it", () => {
    const { program: p, inputs } = createProgramWithInputs({ nums: [4, 9] }, [
      ast.eachTo(ast.item(v("nums"), num(1)), range(num(7), num(9)), []),
    ]);
    expect(narrateNth(p, "loop", 2, inputs)).toBe("Pass 2: nums[1] is 8");
  });

  it("read, swap, and write name an item as the blocks write it, by the variable that holds it", () => {
    const { program: p, inputs } = createProgramWithInputs({ nums: [4, 9, 5], x: 5 }, [
      if_(bin("in", v("x"), v("nums")), []),
    ]);
    expect(narrateNth(p, "read", 1, inputs)).toBe("Read 3 items of nums");
    // A list keeps its name: its items were narrated by the read before the comparison.
    expect(narrateNth(p, "compare", 1, inputs)).toBe("5 in nums ? Yes");

    const runner = run(p, inputs, 1);
    const state = runner.state();
    const ctx = { program: p, state, frame: 0, pass: null };
    const read: Event = { type: "read", nodeId: "none", refs: [{ heap: 1, index: 2 }] };
    expect(say(narrate(read, ctx))).toBe("Read nums[2]: 5");
    const swap: Exchange = {
      type: "swap",
      nodeId: "none",
      a: { heap: 1, index: 1 },
      b: { heap: 1, index: 2 },
    };
    expect(say(narrate(swap, ctx))).toBe("Swapped nums[1] and nums[2]");
    const item: Event = {
      type: "write",
      nodeId: "none",
      ref: { heap: 1, index: 0 },
      value: { t: "none" },
    };
    expect(say(narrate(item, ctx))).toBe("nums[0] is now None");
  });

  it("an item of a list that no variable of the frame references is one of `a list`", () => {
    const { program: p, inputs } = createProgramWithInputs({ grid: [[0, 7]] }, []);
    const state = run(p, inputs, 1).state();
    const ctx = { program: p, state, frame: 0, pass: null };
    // The inner list is allocated before the list that holds it.
    const read: Event = { type: "read", nodeId: "none", refs: [{ heap: 1, index: 1 }] };
    expect(say(narrate(read, ctx))).toBe("Read a list[1]: 7");
  });

  it("the end of the run, an error, and the step Watch this case opens at", () => {
    expect(say(narrateEnd({ type: "done", events: 124, loops: 3 }, 124))).toBe(
      "Finished in 124 steps",
    );
    const error = { nodeId: "x", code: "E_INDEX" as const, params: { index: 5, length: 3 } };
    expect(say(narrateEnd({ type: "error", error, events: 8 }, 9))).toBe(
      "Item 5 does not exist (length 3)",
    );
    const value = { nodeId: "x", code: "E_VALUE" as const, params: { op: "unop", type: "str" } };
    expect(say(narrateEnd({ type: "error", error: value, events: 2 }, 3))).toBe(
      "Negate cannot be used on str",
    );
    expect(say(narrateDifference({ step: 4, line: 1 }))).toBe("This printed line 1");
    expect(say(narrateDifference({ step: 9 }))).toBe("The run ended here");
  });

  it("the line says the error where the run stops on it, a difference at its step, then the end, else the event", () => {
    const p = program([print(str("a")), print(str("b"))]);
    const runner = run(p, {}, 1);
    let first = runner.next();
    while (first.type !== "print") {
      if (first.type === "done" || first.type === "error") throw new Error("no print");
      first = runner.next();
    }
    const state = runner.state();
    const done = { type: "done", events: 2, loops: 0 } as const;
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
          lastEvent: first,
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
    expect(narrateAt({})).toEqual({ text: 'Printed "a"', error: false });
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
    expect(narrateAt({ step: 0, lastEvent: null, state: null })).toBeNull();
  });
});

describe("the narration's words and code (pages.md, Typefaces)", () => {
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
        assign("ok", bin("<", v("i"), num(9))),
        each("k", range(num(1), num(2)), [print(str("Fizz"))]),
        exprStmt(call("f", num(2))),
      ],
      { functions: [fn] },
    );
    expect(codeTexts(getNthNarration(p, "enter", 1))).toEqual(["i ← 6"]);
    expect(codeTexts(getNthNarration(p, "enter", 2))).toEqual(["i == 6"]);
    expect(codeTexts(getNthNarration(p, "write", 1))).toEqual(["i", "6"]);
    expect(codeTexts(getNthNarration(p, "compare", 1))).toEqual(["6 == 6"]);
    expect(codeTexts(getNthNarration(p, "compare", 2))).toEqual(["6 < 9", "True"]);
    expect(codeTexts(getNthNarration(p, "enter", 4))).toEqual(["next in range(1, 2)"]);
    expect(codeTexts(getNthNarration(p, "loop", 1))).toEqual(["k", "1"]);
    expect(codeTexts(getNthNarration(p, "print", 1))).toEqual(["Fizz"]);
    // A call is one piece of code, its parentheses included.
    expect(codeTexts(getNthNarration(p, "call", 1))).toEqual(["f(2)"]);
    expect(codeTexts(getNthNarration(p, "return", 1))).toEqual(["f", "4"]);
  });

  it("draws the items of a list by its variable's name as code, and of `a list` as words", () => {
    const { program: p, inputs } = createProgramWithInputs({ nums: [4, 9, 5], x: 5 }, [
      if_(bin("in", v("x"), v("nums")), []),
    ]);
    expect(codeTexts(getNthNarration(p, "read", 1, inputs))).toEqual(["nums"]);
    const ctx = { program: p, state: run(p, inputs, 1).state(), frame: 0, pass: null };
    const read: Event = { type: "read", nodeId: "none", refs: [{ heap: 1, index: 2 }] };
    expect(codeTexts(narrate(read, ctx))).toEqual(["nums[2]", "5"]);
    const swap: Exchange = {
      type: "swap",
      nodeId: "none",
      a: { heap: 1, index: 1 },
      b: { heap: 1, index: 2 },
    };
    expect(codeTexts(narrate(swap, ctx))).toEqual(["nums[1]", "nums[2]"]);

    const nested = createProgramWithInputs({ grid: [[0, 7]] }, []);
    const inner = {
      program: nested.program,
      state: run(nested.program, nested.inputs, 1).state(),
      frame: 0,
      pass: null,
    };
    const both: Event = {
      type: "read",
      nodeId: "none",
      refs: [
        { heap: 1, index: 0 },
        { heap: 1, index: 1 },
      ],
    };
    expect(say(narrate(both, inner))).toBe("Read 2 items of a list");
    expect(codeTexts(narrate(both, inner))).toEqual([]);
  });

  it("draws the end, a difference, and an error's message as words throughout", () => {
    expect(codeTexts(narrateEnd({ type: "done", events: 124, loops: 3 }, 124))).toEqual([]);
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
