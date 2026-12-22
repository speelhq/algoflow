// One sentence per visible step, as a message key with its params (`run.narrate.*`): the sentence
// of the step's last event other than a visit or a read. Values are written the way blocks write
// them (`True`, `None`, `"text"`), a statement, a comparison, and a location as the chart writes
// them, a comparison with the values of the shown frame and of the items the step read.
import type { WatchStep } from "@/challenges/rows";
import { keyValue, toData } from "@/lang/data";
import { getBlockDef } from "@/blocks/registry";
import { notationTokens } from "@/blocks/types";
import { errorKey, t, toCodeText, type MessageKey, type Params, type Phrase } from "@/i18n/t";
import { toFlowGraph } from "@/lang/flow";
import type { ChartNodeId, Data, Expr, Heap, NodeId, Program } from "@/lang/types";
import { blocksById } from "@/lang/scope";
import { diamondExprs, isExpr, isTarget, findVariableName } from "@/lang/walk";
import { isParseError, createDataExpr } from "@/python/parse";
import { isSameRef, valueAt } from "@/runtime/refs";
import type { Done, Event, Frame, Ref, State } from "@/runtime/types";
import {
  checkText,
  exprText,
  notationText,
  SEPARATOR,
  valueText,
  type Writing,
} from "@/ui/chart/text";

export type Narration = { key: MessageKey; params: Params };

export type NarrateContext = {
  program: Program;
  /** The state after the event (the driver's `state`). */
  state: State;
  /** The driver's `frame`: the frame whose variables name the values. */
  frame: number;
  /** The driver's `pass`, for a step of a loop's take. */
  pass: number | null;
  /** The step's chart node (the driver's `activeNode`), in the routine of the frame. */
  node: ChartNodeId;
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

/** The notation of the block definition that writes a list's item at a position: `{list}[{index}]`. */
const ITEM = getBlockDef("index");
const ITEM_NOTATION = ITEM.notation(ITEM.create());

/**
 * A location as the blocks write it (`nums[2]`): a variable as code, or the `index` block
 * definition's notation as code, with its list named by the variable of the frame that holds it,
 * else `a list` or `a dict` in words, and its position or key as the block of its value writes it.
 */
function refPhrase(ref: Ref, frame: Frame | undefined, heap: Heap, program: Program): Phrase {
  if ("var" in ref) return [toCodeText(ref.var)];
  const holder = findHolder(ref.heap, frame);
  const position = "index" in ref ? ref.index : toData(keyValue(ref.key), heap);
  return notationTokens(ITEM_NOTATION).map((token) => {
    if ("text" in token) return toCodeText(token.text);
    if (token.placeholder !== "list") return toCodeText(exprText(createLiteral(position), program));
    return holder === undefined ? heapKindText(ref.heap, heap) : toCodeText(holder);
  });
}

/**
 * How a comparison is written (`run.md`, Narration): each variable that holds a number, a text, a
 * boolean, or none as its value in the frame, and each target whose place the step read, such as
 * `nums[0]`, as the value read; a list keeps its name.
 */
function comparedWriting(
  frame: Frame | undefined,
  heap: Heap,
  reads: ReadonlyMap<NodeId, string>,
): Writing {
  return {
    variableText: (name) => {
      const value = frame?.vars.get(name);
      return value && !("ref" in value) ? valueText(value, heap) : undefined;
    },
    readText: (expr) => reads.get(expr.id),
  };
}

/** A diamond's question: its condition as compared, except that one variable keeps its name. */
function questionText(expr: Expr, program: Program, writing: Writing): string {
  return findVariableName(expr) === undefined
    ? exprText(expr, program, writing)
    : exprText(expr, program);
}

/** The label of the edge an answer takes. */
const toAnswer = (yes: boolean) => t(yes ? "chart.yes" : "chart.no");

type Write = Extract<Event, { type: "write" }>;

/** Whether two writes exchange their places, each carrying in `from` the place the other writes. */
function isExchange(first: Write, second: Write): boolean {
  return (
    first.from !== undefined &&
    second.from !== undefined &&
    isSameRef(first.from, second.ref) &&
    isSameRef(second.from, first.ref)
  );
}

/**
 * One visible step in one sentence (`run.md`, Narration): the sentence of its last event other
 * than a `visit` or a `read`, or `Running` and its chart node's notation when it has none. A
 * comparison writes every item that the step read as the value read.
 */
export function narrate(events: readonly Event[], ctx: NarrateContext): Narration {
  const { heap } = ctx.state;
  const frame = ctx.state.frames[ctx.frame];
  const blocks = blocksById(ctx.program);
  const told = events.filter((event) => event.type !== "visit" && event.type !== "read");
  const event = told.at(-1);
  const node = toFlowGraph(ctx.program, frame?.routine ?? "main").nodes[ctx.node];
  const block = event ? blocks.get(event.nodeId) : undefined;
  // The value of each item that the step read, by the target that read it; a `read` of `in`
  // names no target (`interpreter.md`, Events, `read`).
  const reads = new Map<NodeId, string>();
  for (const each of events) {
    if (each.type !== "read") continue;
    const target = blocks.get(each.nodeId);
    const [ref] = each.refs;
    if (!ref || !target || !isExpr(target) || !isTarget(target)) continue;
    const value = valueAt(ref, frame?.vars ?? new Map(), heap);
    if (value) reads.set(each.nodeId, valueText(value, heap));
  }
  const writing = comparedWriting(frame, heap, reads);
  const before = told.at(-2);
  if (event?.type === "write" && before?.type === "write" && isExchange(before, event)) {
    return {
      key: "run.narrate.swap",
      params: {
        a: refPhrase(before.ref, frame, heap, ctx.program),
        b: refPhrase(event.ref, frame, heap, ctx.program),
      },
    };
  }
  switch (event?.type) {
    case undefined: {
      const own =
        node?.block === null || node?.block === undefined ? undefined : blocks.get(node.block);
      return {
        key: "run.narrate.enter",
        params: { notation: toCodeText(own ? notationText(own, ctx.program) : "") },
      };
    }
    case "compare": {
      const expr = block && isExpr(block) ? block : undefined;
      // A diamond's whole condition is its question and the edge taken; any other, its value.
      if (diamondExprs(ctx.program).get(event.nodeId)?.mark === "diamond") {
        const condition = toCodeText(expr ? questionText(expr, ctx.program, writing) : "");
        return {
          key: "run.narrate.compareAnswer",
          params: { condition, answer: toAnswer(event.result) },
        };
      }
      const condition = toCodeText(expr ? exprText(expr, ctx.program, writing) : "");
      const value = toCodeText(valueText({ t: "bool", v: event.result }, heap));
      return { key: "run.narrate.compare", params: { condition, value } };
    }
    case "next": {
      const condition = toCodeText(block ? checkText(block, ctx.program, writing) : "");
      return {
        key: "run.narrate.compareAnswer",
        params: { condition, answer: toAnswer(event.value !== undefined) },
      };
    }
    case "write": {
      const what = refPhrase(event.ref, frame, heap, ctx.program);
      const value = toCodeText(valueText(event.value, heap));
      return node?.part === "take"
        ? { key: "run.narrate.loop", params: { pass: ctx.pass ?? 1, what, value } }
        : { key: "run.narrate.write", params: { what, value } };
    }
    case "insert": {
      const what = refPhrase(event.ref, frame, heap, ctx.program);
      const value = toCodeText(valueText(event.value, heap));
      return { key: "run.narrate.insert", params: { value, what } };
    }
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
 * so it is words throughout, as the block editor and the chart draw it (`docs/design/README.md`,
 * Typefaces).
 */
export function narrateEnd(outcome: Done, total: number): Narration {
  return outcome.type === "error"
    ? { key: errorKey(outcome.error.code), params: outcome.error.params }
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
  stepEvents: readonly Event[];
  activeNode: ChartNodeId | null;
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
  const { step, total, outcome, stepEvents, activeNode, state, difference } = position;
  const end = outcome && step === total ? outcome : null;
  if (end?.type === "error") return { narration: narrateEnd(end, total), error: true };
  if (difference && step === difference.step) {
    return { narration: narrateDifference(difference), error: false };
  }
  if (end) return { narration: narrateEnd(end, total), error: false };
  if (activeNode === null || !state) return null;
  const { frame, pass } = position;
  const ctx = { program, state, frame, pass, node: activeNode };
  return { narration: narrate(stepEvents, ctx), error: false };
}
