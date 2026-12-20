// Traversal driven by each block's slots, so no module lists block types.
import {
  expectedArgs,
  getBlockDef,
  notationTokens,
  registryKey,
  type Slot,
} from "@/blocks/registry";
import { needsParens, PRECEDENCE } from "@/python/precedence";
import type { Expr, Block, Name, NodeId, Program, Routine, RoutineDef, Stmt } from "./types";

type Bag = Record<string, unknown>;

export function isExpr(value: unknown): value is Expr {
  return typeof value === "object" && value !== null && "type" in value && "id" in value;
}

/** A draft's text (`language.md`, Expressions, Drafts); undefined for any other value. */
export function draftText(value: unknown): string | undefined {
  return isExpr(value) && value.type === "draft" ? value.text : undefined;
}

/** Whether a value is an empty slot: a draft with no text. */
export function isEmptyDraft(value: unknown): boolean {
  return draftText(value) === "";
}

/** Whether an expression names where a value is stored: its block declares `locate`. */
export function isTarget(expr: Expr): boolean {
  return getBlockDef(registryKey(expr)).locate !== undefined;
}

/**
 * The slot that holds a variable's name: a variable is the block whose one slot is a name. Read
 * from the block's slots, so no module names the variable block.
 */
function findNameSlot(expr: Expr): string | undefined {
  const { slots } = getBlockDef(registryKey(expr));
  const [slot] = slots;
  return slots.length === 1 && slot?.role === "name" ? slot.name : undefined;
}

/** The name an expression reads, when it is a variable. */
export function findVariableName(expr: Expr): string | undefined {
  const slot = findNameSlot(expr);
  const name = slot === undefined ? undefined : (expr as unknown as Bag)[slot];
  return typeof name === "string" ? name : undefined;
}

/** Renames the variable `expr` (in place); throws for an expression that is no variable. */
export function renameVariable(expr: Expr, name: Name): void {
  const slot = findNameSlot(expr);
  if (slot === undefined) throw new Error(`${expr.type} is no variable`);
  (expr as unknown as Bag)[slot] = name;
}

/**
 * The argument a builtin's or method's parameter `name` takes, and its position among the
 * arguments; undefined when the block has no such parameter or that argument is not passed.
 */
export function paramArg(block: Block, name: string): { arg: Expr; index: number } | undefined {
  const index =
    getBlockDef(registryKey(block)).params?.findIndex((param) => param.name === name) ?? -1;
  const args = (block as unknown as Bag).args;
  const arg: unknown = index >= 0 && Array.isArray(args) ? args[index] : undefined;
  return isExpr(arg) ? { arg, index } : undefined;
}

export type SlotExpr = { slot: string; expr: Expr; index?: number };

/** The roles of the slots that hold an expression. */
export type ExprRole = "expr" | "target" | "exprs";

/** Direct expression children with the slot each sits in, and its role; a target is one too. */
export function childSlots(block: Block): Array<SlotExpr & { role: ExprRole }> {
  const def = getBlockDef(registryKey(block));
  const bag = block as unknown as Bag;
  const out: Array<SlotExpr & { role: ExprRole }> = [];
  for (const slot of def.slots) {
    const value = bag[slot.name];
    if ((slot.role === "expr" || slot.role === "target") && isExpr(value)) {
      out.push({ slot: slot.name, role: slot.role, expr: value });
    } else if (slot.role === "exprs" && Array.isArray(value)) {
      value.forEach((item, index) => {
        if (isExpr(item)) out.push({ slot: slot.name, role: slot.role, expr: item, index });
      });
    }
  }
  return out;
}

/** The expression that `stmt` shows as itself: the one its `wrapped` slot holds (`blocks.md`, Slots). */
function findWrapped(stmt: Stmt): Expr | undefined {
  const slot = getBlockDef(registryKey(stmt)).slots.find(
    (each) => each.role === "expr" && each.wrapped,
  );
  const held = slot && (stmt as unknown as Bag)[slot.name];
  return isExpr(held) ? held : undefined;
}

/**
 * The block whose lines a statement shows (`blocks.md`, Methods): the expression in its `wrapped`
 * slot when that expression's block definition declares `lines` and the expression passes a number
 * of arguments that its parameters take, because each field of a method's line edits the argument
 * at its parameter's place; else the statement itself.
 */
export function shownBlock(stmt: Stmt): Block {
  const wrapped = findWrapped(stmt);
  if (!wrapped) return stmt;
  const def = getBlockDef(registryKey(wrapped));
  const callee = def.callee?.(wrapped);
  const fits = callee !== undefined && expectedArgs(def.params ?? [], callee.argc) === undefined;
  return def.lines && fits ? wrapped : stmt;
}

/**
 * The block whose label and help a statement shows (`blocks.md`, Methods): the call in its
 * `wrapped` slot, an expression whose block definition declares `callee`; else the statement.
 */
export function labeledBlock(stmt: Stmt): Block {
  const wrapped = findWrapped(stmt);
  return wrapped && getBlockDef(registryKey(wrapped)).callee ? wrapped : stmt;
}

/**
 * A part of a statement that a placeholder of its lines names (`blocks.md`, Editor lines), which a
 * field edits as one text (`editor.md`, Value line): a slot of the block whose lines the statement
 * shows, or a parameter of that block, a method, whose argument is the item `index` of its `exprs`
 * slot. `role` says how a field reads its text: an argument as one value.
 */
export type Part = {
  /** The placeholder: the slot's or the parameter's name. */
  name: string;
  /** The block that holds it: the statement, or the method whose lines it shows. */
  holder: Block;
  slot: Slot;
  index?: number;
  role: ExprRole;
};

/** The part that placeholder `name` of `holder`'s lines names; none for a slot that holds none. */
function findPart(holder: Block, name: string): Part | undefined {
  const def = getBlockDef(registryKey(holder));
  const slot = def.slots.find((each) => each.name === name);
  if (slot) {
    const { role } = slot;
    return role === "expr" || role === "target" || role === "exprs"
      ? { name, holder, slot, role }
      : undefined;
  }
  const index = def.params?.findIndex((param) => param.name === name) ?? -1;
  const args = def.slots.find((each) => each.role === "exprs");
  if (index < 0 || !args) throw new Error(`${def.key} has no slot or parameter ${name}`);
  return { name, holder, slot: args, index, role: "expr" };
}

/**
 * The parts that the placeholders of a statement's lines name, in their reading order: a draft
 * stands only in one of them (`language.md`, Expressions, Drafts).
 */
export function stmtParts(stmt: Stmt): Part[] {
  const holder = shownBlock(stmt);
  const lines = getBlockDef(registryKey(holder)).lines ?? [];
  return lines.flatMap((line) =>
    notationTokens(line).flatMap((token) => {
      const part = "placeholder" in token ? findPart(holder, token.placeholder) : undefined;
      return part ? [part] : [];
    }),
  );
}

/**
 * What a part holds: an expression, or the items of an `exprs` slot; undefined while an optional
 * slot holds no value.
 */
export function partValue(part: Part): Expr | Expr[] | undefined {
  const held = (part.holder as unknown as Bag)[part.slot.name];
  if (part.index !== undefined) {
    const arg: unknown = Array.isArray(held) ? held[part.index] : undefined;
    return isExpr(arg) ? arg : undefined;
  }
  if (part.role === "exprs") return Array.isArray(held) ? held.filter(isExpr) : undefined;
  return isExpr(held) ? held : undefined;
}

/** A draft of a statement, with the part that holds it and its text. */
export type PartDraft = { part: Part; expr: Expr; text: string };

/**
 * The drafts of a statement, in the order of its parts: each part's value, or item of an `exprs`
 * slot, that is a draft (`language.md`, Expressions, Drafts).
 */
export function stmtDrafts(stmt: Stmt): PartDraft[] {
  return stmtParts(stmt).flatMap((part) => {
    const value = partValue(part);
    const held = value === undefined ? [] : Array.isArray(value) ? value : [value];
    return held.flatMap((expr) => {
      const text = draftText(expr);
      return text === undefined ? [] : [{ part, expr, text }];
    });
  });
}

/** Direct expression children of a statement or expression, in slot order. */
function childExprs(block: Block): Expr[] {
  return childSlots(block).map((entry) => entry.expr);
}

/** Body regions of a statement, in slot order (empty for simple statements). */
export function bodyRegions(stmt: Stmt): Array<{ slot: string; stmts: Stmt[] }> {
  const def = getBlockDef(registryKey(stmt));
  const bag = stmt as unknown as Bag;
  const out: Array<{ slot: string; stmts: Stmt[] }> = [];
  for (const slot of def.slots) {
    const value = bag[slot.name];
    if (slot.role === "body" && Array.isArray(value)) {
      out.push({ slot: slot.name, stmts: value as Stmt[] });
    }
  }
  return out;
}

/** Every statement under `stmts`, pre-order. */
export function* allStmts(stmts: readonly Stmt[]): Generator<Stmt, void, void> {
  for (const stmt of stmts) {
    yield stmt;
    for (const region of bodyRegions(stmt)) yield* allStmts(region.stmts);
  }
}

/** `expr` and every expression under it, pre-order. */
export function* allExprs(expr: Expr): Generator<Expr, void, void> {
  yield expr;
  for (const child of childExprs(expr)) yield* allExprs(child);
}

/** Every expression of a statement (not its regions). */
export function* stmtExprs(stmt: Stmt): Generator<Expr, void, void> {
  for (const child of childExprs(stmt)) yield* allExprs(child);
}

/** Every NodeId under `stmts`: statements and their expressions, pre-order. */
export function* idsUnder(stmts: Stmt[]): Generator<NodeId, void, void> {
  for (const stmt of allStmts(stmts)) {
    yield stmt.id;
    for (const expr of stmtExprs(stmt)) yield expr.id;
  }
}

/** The function that `routine` names, or "main"; undefined for a routine that names no function. */
export function findRoutineDef(program: Program, routine: Routine): RoutineDef | undefined {
  if (routine === "main") return "main";
  return program.functions.find((fn) => fn.id === routine);
}

/** The function that `routine` names, or "main"; throws for a routine that names no function. */
export function getRoutineDef(program: Program, routine: Routine): RoutineDef {
  const found = findRoutineDef(program, routine);
  if (found === undefined) throw new Error(`no function ${routine}`);
  return found;
}

/** The statements of a routine: `main`'s, or a function's body. */
export function routineStmts(program: Program, def: RoutineDef): Stmt[] {
  return def === "main" ? program.main : def.body;
}

/** Every statement in the program: the functions' first, then `main`'s, each pre-order. */
export function* programStmts(program: Program): Generator<Stmt, void, void> {
  for (const fn of program.functions) yield* allStmts(fn.body);
  yield* allStmts(program.main);
}

export function* programExprs(program: Program): Generator<Expr, void, void> {
  for (const stmt of programStmts(program)) yield* stmtExprs(stmt);
}

/**
 * The condition a diamond asks: the slot its block's `branch` or `loop` names, and what it
 * holds.
 */
export function findCondition(block: Block): SlotExpr | undefined {
  const flow = getBlockDef(registryKey(block)).flow;
  if (!flow || !("branch" in flow || "loop" in flow)) return undefined;
  const slot = "branch" in flow ? flow.branch.cond : flow.loop.cond;
  const value = (block as unknown as Bag)[slot];
  return isExpr(value) ? { slot, expr: value } : undefined;
}

const precedence = (expr: Expr) => getBlockDef(registryKey(expr)).precedence?.(expr);

/** Whether a precedence is that of `and` or `or`. */
const isJoining = (level: number | undefined) =>
  level === PRECEDENCE.or || level === PRECEDENCE.and;

/**
 * The operands that each `and` and `or` outside parentheses joins in a condition, in order: the
 * lines a diamond writes the condition in (`chart.md`, Shapes, Diamonds). A condition that joins
 * none is its one operand.
 */
export function conditionOperands(expr: Expr): Expr[] {
  const own = precedence(expr);
  if (own === undefined || !isJoining(own)) return [expr];
  return childSlots(expr).flatMap(({ expr: operand }, index) => {
    const inner = precedence(operand);
    const side = index === 0 ? "left" : "right";
    return inner !== undefined && isJoining(inner) && !needsParens(inner, own, side)
      ? conditionOperands(operand)
      : [operand];
  });
}

/** The mark that a `compare` gives (`run.md`, Path and marks): a diamond's, a comparison's, or none. */
export type CompareMark = "diamond" | "comparison" | null;

/**
 * The mark that the `compare` of each expression of a diamond's condition gives, by id: the whole
 * condition marks the diamond, and in a condition of more than one operand, each operand that is
 * a comparison gets a comparison's mark (`run.md`, Path and marks, A comparison's mark).
 */
export function conditionMarks(condition: Expr): Map<NodeId, CompareMark> {
  const operands = conditionOperands(condition);
  const compared = new Set(
    operands.length > 1
      ? operands.filter((operand) => precedence(operand) === PRECEDENCE.compare)
      : [],
  );
  const marks = new Map<NodeId, CompareMark>();
  for (const expr of allExprs(condition)) {
    marks.set(expr.id, expr === condition ? "diamond" : compared.has(expr) ? "comparison" : null);
  }
  return marks;
}

/** An expression of a diamond's condition: the statement whose diamond asks it, and its mark. */
export type DiamondExpr = { stmt: NodeId; mark: CompareMark };

const diamondExprsCache = new WeakMap<Program, Map<NodeId, DiamondExpr>>();

/** Every expression of each diamond's condition by id (`conditionMarks()`). One pass per Program. */
export function diamondExprs(program: Program): Map<NodeId, DiamondExpr> {
  let found = diamondExprsCache.get(program);
  if (!found) {
    found = new Map();
    for (const stmt of programStmts(program)) {
      const condition = findCondition(stmt);
      if (!condition) continue;
      for (const [id, mark] of conditionMarks(condition.expr))
        found.set(id, { stmt: stmt.id, mark });
    }
    diamondExprsCache.set(program, found);
  }
  return found;
}

/** Every NodeId in the program: functions, statements, expressions. */
export function* programIds(program: Program): Generator<NodeId, void, void> {
  for (const fn of program.functions) {
    yield fn.id;
    yield* idsUnder(fn.body);
  }
  yield* idsUnder(program.main);
}
