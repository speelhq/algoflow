// A block's text as spans: its block's `notation()` with the block's slots filled in, the same in
// every locale; a variable is drawn bold in its own color, a draft as its text, and an empty slot
// as its hint, gray. Operators are parenthesized as the emitter does. Reads slot roles, `hint`,
// `params`, `callee`, `notation`, `text`, `flow`, and `precedence` only, never a type; a variable
// shown with its value is written by the `assign` block's notation.
import { toValue } from "@/lang/data";
import type { Data, Expr, Heap, Block, NodeId, Program, Stmt, Value } from "@/lang/types";
import {
  conditionOperands,
  conditionMarks,
  findCondition,
  draftSlots,
  draftText,
  isEmptyDraft,
  isExpr,
  paramArg,
  findParam,
  findVariableName,
} from "@/lang/walk";
import {
  getBlockDef,
  getLinesBlock,
  registryKey,
  findSlot,
  blockNotation,
} from "@/blocks/registry";
import type { BlockDef, Side } from "@/blocks/types";
import { needsParens, PRECEDENCE } from "@/python/precedence";
import { pyString } from "@/python/strings";
import { str, writeValueStart } from "@/runtime/values";

type Bag = Record<string, unknown>;

/** A token of a notation or a template: its own text, or a placeholder naming a slot or a param. */
export type NotationToken = { text: string } | { placeholder: string };

/**
 * A notation or a template as its own text and its placeholders in reading order: the one
 * reading of either.
 */
export function notationTokens(template: string): NotationToken[] {
  const tokens: NotationToken[] = [];
  let at = 0;
  for (const found of template.matchAll(/\{(\w+)\}/g)) {
    if (found.index > at) tokens.push({ text: template.slice(at, found.index) });
    tokens.push({ placeholder: found[1] ?? "" });
    at = found.index + found[0].length;
  }
  if (at < template.length) tokens.push({ text: template.slice(at) });
  return tokens;
}

/**
 * A span of a block's text: the template's own words, or what a slot holds (`slot` names the
 * statement's slot it belongs to, which a click on the span opens). `variable` marks a variable's
 * name, and `hint` the hint of an empty slot. A caption takes its chart node's place as a span
 * with text alone (`chart.md`, Shapes).
 */
export type NotationSpan = {
  text: string;
  slot?: string;
  hint?: boolean;
  variable?: boolean;
  /** The slot the editor's caret is in. */
  underline?: boolean;
  /**
   * The comparison whose line of a split condition the span is on, which the comparison's mark
   * stands beside (`run.md`, Path and marks, A comparison's mark).
   */
  comparison?: NodeId;
};

/** The text the spans spell. */
export function joinSpans(spans: readonly NotationSpan[]): string {
  return spans.map((span) => span.text).join("");
}

/** The hint of an expression's slot that no call of the program's function names (`blocks.md`, Notation, Drawing). */
export const VALUE_HINT = "value";

/**
 * The hint of placeholder `name` of a statement, or of a method that declares `statement`
 * (`blocks.md`, Notation, Drawing): the `hint` that its slot declares, which every expression slot
 * of one declares, or a parameter's name.
 */
export function slotHint(block: Block, name: string): string {
  const found = findSlot(block, name);
  const hint = found && "hint" in found ? found.hint : findParam(block, name)?.name;
  if (hint === undefined) throw new Error(`slot ${name} of ${registryKey(block)} declares no hint`);
  return hint;
}

/**
 * The hint of an empty value in placeholder `name` of an expression, at position `index` of a list
 * of values (`blocks.md`, Notation, Drawing): for a method that declares `statement`, its slot's
 * hint or its parameter's name, as its line writes them; for an argument of a call of the
 * program's function, the parameter's name; else `value`.
 */
export function exprHint(
  holder: Expr,
  name: string,
  index: number | undefined,
  program: Program,
): string {
  const def = getBlockDef(registryKey(holder));
  if (def.statement) return slotHint(holder, name);
  const callee = def.callee?.(holder);
  const fn =
    callee?.family === "function"
      ? program.functions.find((each) => each.name === callee.name)
      : undefined;
  return (index === undefined ? undefined : fn?.params[index]) ?? VALUE_HINT;
}

/**
 * How an expression is written: `variableText` gives the text a variable is written as instead of
 * its name, and `readText` the text an expression is written as instead of its notation.
 */
export type Writing = {
  variableText?: (name: string) => string | undefined;
  readText?: (expr: Expr) => string | undefined;
};

/**
 * A template as spans, each placeholder replaced by the spans `fill` gives. The template's own
 * text has its spaces collapsed as in a sentence, so a placeholder that holds nothing leaves
 * no double or edge space; what a placeholder holds keeps its text, a text's spaces included. A
 * span left with no text is dropped.
 */
export function filledSpans(
  template: string,
  fill: (name: string) => NotationSpan[],
): NotationSpan[] {
  const spans = notationTokens(template).flatMap((token) =>
    "text" in token
      ? [{ span: { text: token.text }, own: true }]
      : fill(token.placeholder).map((span) => ({ span, own: false })),
  );
  const out: { span: NotationSpan; own: boolean }[] = [];
  for (const { span, own } of spans) {
    const before = out.at(-1)?.span.text ?? "";
    let text = span.text;
    if (own) {
      text = text.replace(/\s+/g, " ");
      if (before === "" || before.endsWith(" ")) text = text.replace(/^ /, "");
    }
    if (text !== "") out.push({ span: { ...span, text }, own });
  }
  const last = out.at(-1);
  if (last?.own) last.span.text = last.span.text.replace(/ $/, "");
  // Adjacent text of one slot is one span.
  const merged: NotationSpan[] = [];
  for (const { span } of out) {
    const before = merged[merged.length - 1];
    if (before && isPlain(before) && isPlain(span) && before.slot === span.slot) {
      before.text += span.text;
    } else if (span.text !== "") merged.push({ ...span });
  }
  return merged;
}

const isPlain = (span: NotationSpan) => !span.variable && !span.hint && !span.underline;

/** Whether an expression is a call: its notation ends with its own parenthesis (`abs({x})`). */
export function isCall(expr: Expr): boolean {
  const last = notationTokens(blockNotation(expr)).at(-1);
  return last !== undefined && "text" in last && last.text.endsWith(")");
}

const exprPrecedence = (expr: Expr) => getBlockDef(registryKey(expr)).precedence?.(expr);

/**
 * The precedence the value in slot `slot` of `block` binds at: the block's own, as an operator's
 * values do, else an atom's where the slot declares one (the list of an item), else none.
 */
export function bindsAt(block: Block, slot: string): number | undefined {
  const def = getBlockDef(registryKey(block));
  const own = def.shape === "expr" ? def.precedence?.(block as Expr) : undefined;
  const found = findSlot(block, slot);
  return own ?? (found?.role === "expr" && found.atom ? PRECEDENCE.atom : undefined);
}

/** How a value is placed: the precedence it binds at, and the side of its operator it stands on. */
type Placing = { binds: number | undefined; side?: Side };

/**
 * Whether `child`, the value `held` places, is put in parentheses: as the emitter does. A value
 * with no side binds as an atom, tighter than every operation.
 */
export function isParenthesized(child: Expr, held: Placing): boolean {
  const own = exprPrecedence(child);
  if (own === undefined || held.binds === undefined) return false;
  return held.side === undefined ? own < held.binds : needsParens(own, held.binds, held.side);
}

function inParentheses(spans: NotationSpan[]): NotationSpan[] {
  return [{ text: "(" }, ...spans, { text: ")" }];
}

/** The spans of the value `held` places, written as `hint` when it is an empty slot. */
function operandSpans(
  child: Expr,
  held: Placing,
  hint: string,
  program: Program,
  writing: Writing,
): NotationSpan[] {
  if (isEmptyDraft(child)) return [{ text: hint, hint: true }];
  const spans = exprSpans(child, program, writing);
  return isParenthesized(child, held) ? inParentheses(spans) : spans;
}

/**
 * What a placeholder of a block's notation or template holds: an expression slot (with the side
 * of its operator that it declares), a target slot, or a builtin's parameter (its argument), a
 * list of values, a name, or a literal or an operator as its block writes it. Undefined when the
 * placeholder holds nothing drawn (a body).
 */
export type Held =
  | ({ role: "expr"; expr: Expr | undefined } & Placing)
  | { role: "exprs"; items: Expr[] }
  | { role: "name"; name: string }
  | { role: "literal" | "operator"; text: string };

/** What the placeholder `name` of `block`'s notation or template holds. */
export function placeholderValue(block: Block, name: string): Held | undefined {
  const def = getBlockDef(registryKey(block));
  const slot = findSlot(block, name);
  if (!slot) {
    // A builtin's notation names its parameters (`{a}`, `{b}`).
    const found = paramArg(block, name);
    return found && { role: "expr", expr: found.arg, binds: bindsAt(block, name) };
  }
  const value = (block as unknown as Bag)[name];
  switch (slot.role) {
    // A target is written as the expression it is (`language.md`, Statements).
    case "expr":
    case "target": {
      const expr = isExpr(value) ? value : undefined;
      const binds = bindsAt(block, name);
      return slot.role === "expr" && slot.side
        ? { role: "expr", expr, binds, side: slot.side }
        : { role: "expr", expr, binds };
    }
    case "exprs":
      return { role: "exprs", items: Array.isArray(value) ? value.filter(isExpr) : [] };
    case "name":
      return { role: "name", name: typeof value === "string" ? value : "" };
    case "literal":
    case "operator":
      return { role: slot.role, text: writtenText(block, def, name) };
    case "body":
      return undefined;
  }
}

/**
 * An expression as the chart writes it, a draft as its text and each empty slot in it as its hint
 * (`blocks.md`, Notation, Drawing). An empty slot itself is written by what holds it, which gives
 * its hint.
 */
export function exprSpans(expr: Expr, program: Program, writing: Writing = {}): NotationSpan[] {
  if (isEmptyDraft(expr)) throw new Error(`empty slot ${expr.id} is written by what holds it`);
  // A draft's text is no template: a `{` in it is the learner's.
  const typed = draftText(expr);
  if (typed !== undefined) return [{ text: typed }];
  const read = writing.readText?.(expr);
  if (read !== undefined) return [{ text: read }];
  const name = findVariableName(expr);
  if (name !== undefined) {
    const text = writing.variableText?.(name);
    return text === undefined ? [{ text: name, variable: true }] : [{ text }];
  }
  return filledSpans(blockNotation(expr), (placeholderName) =>
    placeholderSpans(expr, placeholderName, program, writing),
  );
}

/** What the placeholder `name` of an expression's notation holds, as the chart writes it. */
function placeholderSpans(
  expr: Expr,
  name: string,
  program: Program,
  writing: Writing,
): NotationSpan[] {
  const held = placeholderValue(expr, name);
  switch (held?.role) {
    case "expr":
      return held.expr
        ? operandSpans(held.expr, held, exprHint(expr, name, undefined, program), program, writing)
        : [];
    case "exprs":
      return listSpans(held.items, (item, i) =>
        operandSpans(item, ARGUMENT, exprHint(expr, name, i, program), program, writing),
      );
    case "name":
      return [{ text: held.name }];
    case "literal":
    case "operator":
      return [{ text: held.text }];
    default:
      return [];
  }
}

/** What separates items, arguments, and parameters, as Python separates them, in every locale. */
export const SEPARATOR = ", ";

function listSpans(
  items: Expr[],
  write: (item: Expr, i: number) => NotationSpan[],
): NotationSpan[] {
  return items.flatMap((item, i) =>
    i === 0 ? write(item, i) : [{ text: SEPARATOR }, ...write(item, i)],
  );
}

/** How a list places an item: unparenthesized, as `, ` separates it. */
const ARGUMENT: Placing = { binds: undefined };

/** What the notation writes for a literal or an operator slot: `text()`, else its value. */
function writtenText(block: Block, def: BlockDef, slot: string): string {
  const value = (block as unknown as Bag)[slot];
  return (
    def.text?.(block, slot) ||
    (typeof value === "string" || typeof value === "number" ? String(value) : "")
  );
}

/** The text of an expression as the chart writes it. */
export function exprText(expr: Expr, program: Program, writing: Writing = {}): string {
  return joinSpans(exprSpans(expr, program, writing));
}

/**
 * What one slot of a statement, or one part of a method that declares `statement`, holds, as the
 * chart writes it, each span naming the slot. An empty slot is written as the slot's hint.
 */
export function slotSpans(block: Block, name: string, program: Program): NotationSpan[] {
  const spans = (): NotationSpan[] => {
    const held = placeholderValue(block, name);
    switch (held?.role) {
      case "expr":
        return held.expr ? operandSpans(held.expr, held, slotHint(block, name), program, {}) : [];
      case "exprs":
        return listSpans(held.items, (item) =>
          operandSpans(item, ARGUMENT, slotHint(block, name), program, {}),
        );
      case "literal":
      case "operator":
        return [{ text: held.text }];
      default:
        return [];
    }
  };
  return spans().map((span) => ({ ...span, slot: name }));
}

/** A statement's notation, or a loop's check or take, as spans, one or more per slot. */
function stmtSpans(notation: string, block: Block, program: Program): NotationSpan[] {
  return filledSpans(notation, (name) => slotSpans(block, name, program));
}

/**
 * A block's notation as spans: an expression as the chart writes it, a statement by its slots, or
 * by the parts of the method that it wraps (`blocks.md`, Methods), so a click on a part opens it.
 */
export function notationSpans(block: Block, program: Program): NotationSpan[] {
  if (getBlockDef(registryKey(block)).shape === "expr") return exprSpans(block as Expr, program);
  const shown = getLinesBlock(block as Stmt);
  return stmtSpans(blockNotation(shown), shown, program);
}

/**
 * A template of a statement's slots, or of the parts of the method it wraps, as the block menu
 * writes the block it inserts: each part that holds nothing written as its hint, an `exprs` slot
 * with no item and an optional slot with no value included (`editor.md`, Block menu).
 */
export function templateWithHints(
  template: string,
  block: Block,
  program: Program,
): NotationSpan[] {
  return filledSpans(template, (name) => {
    const spans = slotSpans(block, name, program);
    return spans.length > 0 ? spans : [{ text: slotHint(block, name), hint: true, slot: name }];
  });
}

/** A block's notation as text. */
export function notationText(block: Block, program: Program): string {
  return joinSpans(notationSpans(block, program));
}

/** Whether a statement holds a draft in one of its slots. */
export function holdsDraft(stmt: Stmt): boolean {
  return draftSlots(stmt).length > 0;
}

/**
 * The chart's own texts, the same in every locale as a notation is, so no chart node's text comes
 * from a catalog (`chart.md`, Shapes).
 */
export const CHART_TEXT = {
  start: "Start",
  /** A function chart's `Start`: `Start double(x)`. */
  functionStart: "Start {signature}",
  end: "End",
  /** An Input chart node: `Input n ← 15`. */
  input: "Input {assignment}",
  /** A loop over values' check: `next in range(1, n + 1)` (`blocks.md`, Flow). */
  check: "next in {values}",
  /** A loop over values' take: `i ← next`. */
  take: "{var} ← next",
};

/** The texts of a loop over values' chart nodes other than its body. */
export type LoopPart = "check" | "take";

/**
 * A loop over values' check or take as spans, its `{values}` and `{var}` the slots that the
 * block definition's `each` names; none for another block.
 */
export function loopPartSpans(block: Block, part: LoopPart, program: Program): NotationSpan[] {
  const flow = getBlockDef(registryKey(block)).flow;
  if (!flow || !("each" in flow)) return [];
  const { values, var: target } = flow.each;
  return filledSpans(CHART_TEXT[part], (name) =>
    slotSpans(block, name === "values" ? values : target, program),
  );
}

/**
 * A loop over values' check as text, its values written as `writing` writes an expression; empty
 * for another block.
 */
export function checkText(block: Block, program: Program, writing: Writing): string {
  const flow = getBlockDef(registryKey(block)).flow;
  const values = flow && "each" in flow ? (block as unknown as Bag)[flow.each.values] : undefined;
  if (!isExpr(values) || isEmptyDraft(values))
    return joinSpans(loopPartSpans(block, "check", program));
  return joinSpans(filledSpans(CHART_TEXT.check, () => exprSpans(values, program, writing)));
}

/**
 * A diamond's text in lines: its condition, each operand of its `and` and `or` ending a line, so
 * the next line starts with the operator (`chart.md`, Shapes, Diamonds). Each span names the
 * condition's slot, and on a line whose operand is a comparison, that comparison. An empty
 * condition is its hint.
 */
export function conditionLines(block: Block, program: Program): NotationSpan[][] {
  const condition = findCondition(block);
  if (!condition) return [];
  const operands = conditionOperands(condition.expr);
  const lines =
    operands.length > 1
      ? exprLines(condition.expr, new Set(operands.map((operand) => operand.id)), program)
      : [{ spans: slotSpans(block, condition.slot, program), operand: undefined }];
  const marks = conditionMarks(condition.expr);
  return lines.map(({ spans, operand }) => {
    const comparison = operand && marks.get(operand.id) === "comparison" ? operand.id : undefined;
    return spans.map((span) => ({ ...span, slot: condition.slot, comparison }));
  });
}

/** A line of a condition, with the operand that it holds. */
type Line = { spans: NotationSpan[]; operand: Expr | undefined };

/**
 * A condition of more than one operand as the chart writes it, in lines: each of `operands`, the
 * ids of `conditionOperands()`, ends its line, and each line holds one operand. The space after an
 * operand stays at the end of its line, so the lines read on as one text.
 */
function exprLines(expr: Expr, operands: ReadonlySet<NodeId>, program: Program): Line[] {
  const lines: Line[] = [{ spans: [], operand: undefined }];
  const append = (...spans: NotationSpan[]) => lines.at(-1)?.spans.push(...spans);
  const hold = (operand: Expr | undefined) => {
    const line = lines.at(-1);
    if (line) line.operand = operand;
  };
  let ended = false;
  for (const token of notationTokens(blockNotation(expr))) {
    if ("text" in token) {
      const space = /^\s*/.exec(token.text)?.[0] ?? "";
      const rest = token.text.slice(space.length);
      if (ended && space) append({ text: space });
      if (ended) lines.push({ spans: [], operand: undefined });
      const text = ended ? rest : token.text;
      if (text) append({ text });
      ended = false;
      continue;
    }
    const held = placeholderValue(expr, token.placeholder);
    const operand = held?.role === "expr" ? held.expr : undefined;
    if (held?.role === "expr" && operand !== undefined && !operands.has(operand.id)) {
      const [first, ...rest] = exprLines(operand, operands, program);
      append(...(first?.spans ?? []));
      hold(first?.operand);
      lines.push(...rest);
    } else {
      append(...placeholderSpans(expr, token.placeholder, program, {}));
      if (held?.role === "expr") hold(operand);
    }
    ended = held?.role === "expr";
  }
  return lines;
}

/**
 * A scalar as the blocks write it: a text as the emitter writes a text literal, escapes included,
 * so it stays on one line (`"a\nb"`), and the rest as `str()` (`True`, `None`).
 */
function scalarText(scalar: Value, heap: Heap): string {
  return scalar.t === "str" ? pyString(scalar.v) : str(scalar, heap);
}

/** The mark that ends each kind of value that the blocks write between marks. */
const CLOSING_MARKS: Partial<Record<Value["t"], string>> = { list: "]", dict: "}", str: '"' };

/**
 * The most characters of a value that any place writes, more than the widest panel shows on one
 * line (`pages.md`, Values on one line).
 */
const MOST_CHARACTERS = 300;

/**
 * A value as the blocks write it, apart from its closing mark (`]`, `}`, `"`, or none), so a place
 * that holds one line can keep the mark where its edge cuts the text. A value of more than 300
 * characters is written up to there and `…`, so a list of a million items costs no more than a
 * short one (`pages.md`, Values on one line).
 */
export function valueTextParts(value: Value, heap: Heap): { text: string; close: string } {
  const close = CLOSING_MARKS[value.t] ?? "";
  const start = writeValueStart(
    value,
    heap,
    (scalar) => scalarText(scalar, heap),
    MOST_CHARACTERS + 1,
  );
  if (start.length > MOST_CHARACTERS) {
    return { text: `${start.slice(0, MOST_CHARACTERS)}…`, close };
  }
  return { text: start.slice(0, start.length - close.length), close };
}

/**
 * A value as the blocks write it, every item of a list included up to 300 characters, and then
 * `…` and its closing mark. A place that holds one line cuts it at its edge, not here (`pages.md`,
 * Values on one line).
 */
export function valueText(value: Value, heap: Heap): string {
  const { text, close } = valueTextParts(value, heap);
  return `${text}${close}`;
}

/** A case's input value (`Input n ← 15`), written like any other value. */
export function dataText(data: Data): string {
  const heap: Heap = new Map();
  return valueText(toValue(data, heap), heap);
}

/** The block whose notation writes a variable with its value. */
const ASSIGN = getBlockDef("assign").create();

/**
 * A variable shown with its value, written as an assignment writes it (`n ← 15`): its name in
 * the target's place, a variable, and the value's text in the value's.
 */
export function assignmentSpans(name: string, value: string): NotationSpan[] {
  return filledSpans(blockNotation(ASSIGN), (placeholderName) =>
    findSlot(ASSIGN, placeholderName)?.role === "target"
      ? [{ text: name, variable: true }]
      : [{ text: value }],
  );
}

/** A variable shown with its value, as text (`n ← 15`). */
export function assignmentText(name: string, value: string): string {
  return joinSpans(assignmentSpans(name, value));
}

/** An Input chart node's text, its name a variable (`Input n ← 15`). */
export function inputSpans(name: string, value: Data): NotationSpan[] {
  return filledSpans(CHART_TEXT.input, () => assignmentSpans(name, dataText(value)));
}
