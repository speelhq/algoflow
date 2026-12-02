// One sentence per event, as a message key with its params (`run.narrate.*`). Values
// are written the way blocks write them (`True`, `None`, `"text"`), a statement, a comparison,
// and a location as the chart writes them, a comparison with the values of the shown frame.
import type { WatchStep } from "@/challenges/rows";
import { keyValue, toData } from "@/lang/data";
import { errorKey, errorParams, t, toCodeText, type MessageKey, type Params } from "@/i18n/t";
import type { Data, Expr, Heap, Program } from "@/lang/types";
import { blocksById } from "@/lang/scope";
import { findCondition, diamondExprs, isExpr, findVariableName } from "@/lang/walk";
import { isParseError, createDataExpr } from "@/python/parse";
import { valueAt } from "@/runtime/refs";
import type { Done, Frame, Ref, State } from "@/runtime/types";
import type { StepEvent } from "@/store/steps";
import {
  exprText,
  joinSpans,
  loopPartSpans,
  notationText,
  SEPARATOR,
  valueText,
} from "@/ui/chart/text";

export type Narration = { key: MessageKey; params: Params };

export type NarrateContext = {
  program: Program;
  /** The state after the event (the driver's `state`). */
  state: State;
  /** The driver's `frame`: the frame whose variables name the values. */
  frame: number;
  /** The driver's `pass`, for a `loop` event. */
  pass: number | null;
};

/** The first variable of the frame that holds a heap entry. */
function findHolder(ref: number, frame: Frame | undefined): string | undefined {
  for (const [name, value] of frame?.vars ?? []) {
    if ("ref" in value && value.ref === ref) return name;
  }
  return undefined;
}

/** A heap entry that no variable of the frame holds: `a list` or `a dict`. */
function heapKindText(ref: number, heap: Heap): string {
  return t(heap.get(ref)?.type === "dict" ? "run.narrate.ref.dict" : "run.narrate.ref.list");
}

/** A position or a key as the block of its value writes it. */
function createLiteral(data: Data): Expr {
  const expr = createDataExpr(data);
  if (isParseError(expr)) throw new Error(`no block writes ${JSON.stringify(data)}`);
  return expr;
}

/**
 * A location as the blocks write it (`nums[2]`, `counts["a"]`), its list or dict named by the
 * variable of the frame that holds it.
 */
function refText(ref: Ref, frame: Frame | undefined, heap: Heap, program: Program): string {
  if ("var" in ref) return ref.var;
  const name = findHolder(ref.heap, frame) ?? heapKindText(ref.heap, heap);
  const holder: Expr = { id: "", type: "var", name };
  const target: Expr =
    "index" in ref
      ? { id: "", type: "index", list: holder, index: createLiteral(ref.index) }
      : { id: "", type: "key", dict: holder, key: createLiteral(toData(keyValue(ref.key), heap)) };
  return exprText(target, program);
}

/**
 * A comparison as the chart writes it, each variable that holds a number, a text, a boolean,
 * or none written as its value in the shown frame; a list keeps its name.
 */
function comparedText(expr: Expr, frame: Frame | undefined, heap: Heap, program: Program): string {
  return exprText(expr, program, {
    variableText: (name) => {
      const value = frame?.vars.get(name);
      return value && !("ref" in value) ? valueText(value, heap) : undefined;
    },
  });
}

/** A diamond's question: its condition as compared, except that one variable keeps its name. */
function questionText(expr: Expr, frame: Frame | undefined, heap: Heap, program: Program): string {
  return findVariableName(expr) === undefined
    ? comparedText(expr, frame, heap, program)
    : exprText(expr, program);
}

export function narrate(event: StepEvent, ctx: NarrateContext): Narration {
  const { heap } = ctx.state;
  const frame = ctx.state.frames[ctx.frame];
  const block = blocksById(ctx.program).get(event.nodeId);
  switch (event.type) {
    case "enter": {
      if (!block) return { key: "run.narrate.enter", params: { notation: toCodeText("") } };
      const condition = findCondition(block);
      if (condition) {
        return {
          key: "run.narrate.check",
          params: { condition: toCodeText(exprText(condition.expr, ctx.program)) },
        };
      }
      // A loop over values is entered at its check, which the chart shows as current.
      const check = loopPartSpans(block, "check", ctx.program);
      return check.length === 0
        ? {
            key: "run.narrate.enter",
            params: { notation: toCodeText(notationText(block, ctx.program)) },
          }
        : { key: "run.narrate.check", params: { condition: toCodeText(joinSpans(check)) } };
    }
    case "read": {
      const [first] = event.refs;
      if (event.refs.length !== 1 || !first) {
        const heapRef = first && "heap" in first ? first.heap : -1;
        const holder = findHolder(heapRef, frame);
        // A variable's name is code, and `a list` is words.
        const name = holder === undefined ? heapKindText(heapRef, heap) : toCodeText(holder);
        return { key: "run.narrate.readMany", params: { count: event.refs.length, name } };
      }
      const value = valueAt(first, frame?.vars ?? new Map(), heap);
      return {
        key: "run.narrate.read",
        params: {
          what: toCodeText(refText(first, frame, heap, ctx.program)),
          value: toCodeText(value ? valueText(value, heap) : ""),
        },
      };
    }
    case "compare": {
      const expr = block && isExpr(block) ? block : undefined;
      // A diamond's whole condition is its question and the edge taken; any other, its value.
      if (diamondExprs(ctx.program).get(event.nodeId)?.mark === "diamond") {
        const condition = toCodeText(expr ? questionText(expr, frame, heap, ctx.program) : "");
        const answer = t(event.result ? "chart.yes" : "chart.no");
        return { key: "run.narrate.compareAnswer", params: { condition, answer } };
      }
      const condition = toCodeText(expr ? comparedText(expr, frame, heap, ctx.program) : "");
      const value = toCodeText(valueText({ t: "bool", v: event.result }, heap));
      return { key: "run.narrate.compare", params: { condition, value } };
    }
    case "write":
      return {
        key: "run.narrate.write",
        params: {
          what: toCodeText(refText(event.ref, frame, heap, ctx.program)),
          value: toCodeText(valueText(event.value, heap)),
        },
      };
    case "swap":
      return {
        key: "run.narrate.swap",
        params: {
          a: toCodeText(refText(event.a, frame, heap, ctx.program)),
          b: toCodeText(refText(event.b, frame, heap, ctx.program)),
        },
      };
    case "loop":
      return event.ref !== undefined && event.value
        ? {
            key: "run.narrate.loop",
            params: {
              pass: ctx.pass ?? 1,
              what: toCodeText(refText(event.ref, frame, heap, ctx.program)),
              value: toCodeText(valueText(event.value, heap)),
            },
          }
        : { key: "run.narrate.loopPlain", params: { pass: ctx.pass ?? 1 } };
    case "print":
      return { key: "run.narrate.print", params: { text: toCodeText(event.text) } };
    case "call": {
      const args = event.args.map((arg) => valueText(arg, heap)).join(SEPARATOR);
      return { key: "run.narrate.call", params: { call: toCodeText(`${event.fn}(${args})`) } };
    }
    case "return":
      return {
        key: "run.narrate.return",
        params: { fn: toCodeText(event.fn), value: toCodeText(valueText(event.value, heap)) },
      };
  }
}

/**
 * The end of the run: `Finished in N steps`, or the error's message, whose params hold no code,
 * so it is words throughout, as the block editor and the chart draw it (`pages.md`, Typefaces).
 */
export function narrateEnd(outcome: Done, total: number): Narration {
  return outcome.type === "error"
    ? { key: errorKey(outcome.error.code), params: errorParams(outcome.error.params) }
    : { key: "run.narrate.done", params: { steps: total } };
}

/** What happened at the step `Watch this case` opened at. */
export function narrateDifference(difference: WatchStep): Narration {
  return difference.line === undefined
    ? { key: "run.narrate.difference.end", params: {} }
    : { key: "run.narrate.difference.line", params: { line: difference.line } };
}

/** The driver's position, as the run store holds it. */
export type Position = {
  step: number;
  total: number;
  outcome: Done | null;
  lastEvent: StepEvent | null;
  state: State | null;
  frame: number;
  pass: number | null;
  /** Where `Watch this case` opened. */
  difference: WatchStep | null;
};

/** The one sentence of the narration line, and whether it is an error's message. */
export type Told = { narration: Narration; error: boolean };

/**
 * What the narration line says at a position: an error wherever the run stops on it, a
 * difference in place of its step, the end, else the event; nothing before the first step.
 */
export function narratePosition(position: Position, program: Program): Told | null {
  const { step, total, outcome, lastEvent, state, difference } = position;
  const end = outcome && step === total ? outcome : null;
  if (end?.type === "error") return { narration: narrateEnd(end, total), error: true };
  if (difference && step === difference.step) {
    return { narration: narrateDifference(difference), error: false };
  }
  if (end) return { narration: narrateEnd(end, total), error: false };
  if (!lastEvent || !state) return null;
  const { frame, pass } = position;
  return { narration: narrate(lastEvent, { program, state, frame, pass }), error: false };
}
