// The only registry. The interpreter, the emitter, the parser, validation, the chart, the block
// menu, and the block editor all dispatch through `getBlockDef(registryKey(block))`.
import type { Block, Expr, Stmt } from "@/lang/types";
import { assign } from "./assign";
import { binop } from "./binop";
import { bool } from "./bool";
import { breakStmt } from "./break";
import { call } from "./call";
import { abs } from "./call-abs";
import { floatCall } from "./call-float";
import { intCall } from "./call-int";
import { len } from "./call-len";
import { max } from "./call-max";
import { min } from "./call-min";
import { randomInt } from "./call-randint";
import { range } from "./call-range";
import { strCall } from "./call-str";
import { sum } from "./call-sum";
import type { Category } from "./categories";
import { continueStmt } from "./continue";
import { draft } from "./draft";
import { exprStmt } from "./expr";
import { each } from "./each";
import { ifStmt } from "./if";
import { index } from "./index";
import { append } from "./method-append";
import { insert } from "./method-insert";
import { list } from "./list";
import { none } from "./none";
import { num } from "./num";
import { print } from "./print";
import { returnStmt } from "./return";
import { str } from "./str";
import { swap } from "./swap";
import { builtinKey, expectedArgs, methodKey, type BlockDef, type Slot } from "./types";
import { unop } from "./unop";
import { variable } from "./var";
import { whileStmt } from "./while";

const ALL: BlockDef[] = [
  // statements
  assign,
  ifStmt,
  each,
  whileStmt,
  breakStmt,
  continueStmt,
  print,
  exprStmt,
  returnStmt,
  swap,
  // the method statements, in the block menu's order (`editor.md`, Block menu)
  append,
  insert,
  // expressions, in the order of the value list's entries
  draft,
  num,
  variable,
  str,
  bool,
  none,
  list,
  unop,
  randomInt,
  range,
  // the items of a list before `Join with another list`, which `binop` declares
  index,
  len,
  sum,
  binop,
  abs,
  max,
  min,
  strCall,
  intCall,
  floatCall,
  call,
];

export const BLOCK_DEFS: ReadonlyMap<string, BlockDef> = new Map(ALL.map((def) => [def.key, def]));

export function hasBlockDef(key: string): boolean {
  return BLOCK_DEFS.has(key);
}

export function getBlockDef(key: string): BlockDef {
  const def = BLOCK_DEFS.get(key);
  if (!def) throw new Error(`unknown block definition "${key}"`);
  return def;
}

/** Registry key of a block: its type, or `call:<fn>` / `method:<name>` for builtins. */
export function registryKey(block: Block): string {
  if (block.type === "call")
    return BLOCK_DEFS.has(builtinKey(block.fn)) ? builtinKey(block.fn) : "call";
  if (block.type === "method") return methodKey(block.name);
  return block.type;
}

/** The slot `name` that `block`'s definition declares, if it declares one. */
export function findSlot(block: Block, name: string): Slot | undefined {
  return getBlockDef(registryKey(block)).slots.find((slot) => slot.name === name);
}

/** A block's notation (`blocks.md`, Notation). */
export function blockNotation(block: Block): string {
  return getBlockDef(registryKey(block)).notation(block);
}

/**
 * The lines of a statement, or of a method that declares `statement`, in the block editor
 * (`blocks.md`, Editor lines); throws for any other expression.
 */
export function getEditorLines(block: Block): readonly string[] {
  const { lines } = getBlockDef(registryKey(block));
  if (!lines) throw new Error(`${registryKey(block)} declares no editor lines`);
  return lines;
}

/**
 * Whether a statement that wraps `expr` shows its lines: its block definition declares lines, and
 * its parameters take the count of arguments it passes, because a line has one field per
 * parameter (`blocks.md`, Methods).
 */
export function showsLines(expr: Expr): boolean {
  const def = getBlockDef(registryKey(expr));
  const argc = def.callee?.(expr).argc ?? 0;
  return def.lines !== undefined && expectedArgs(def.params ?? [], argc) === undefined;
}

/**
 * The block whose lines a statement shows, which holds the slots and the parameters of its
 * fields: the expression it wraps when the statement shows that expression's lines
 * (`showsLines`), else the statement itself (`blocks.md`, Methods).
 */
export function getLinesBlock(stmt: Stmt): Block {
  const wrapped = getBlockDef(registryKey(stmt)).wraps?.(stmt);
  return wrapped && showsLines(wrapped) ? wrapped : stmt;
}

/**
 * The key of the block definition whose label and help a statement shows: that of the call it
 * wraps, else its own, as while its field holds a draft (`blocks.md`, Methods).
 */
export function getShownKey(stmt: Stmt): string {
  const wrapped = getBlockDef(registryKey(stmt)).wraps?.(stmt);
  const isCall = wrapped !== undefined && getBlockDef(registryKey(wrapped)).callee !== undefined;
  return registryKey(isCall ? wrapped : stmt);
}

/** Block menu entries of one category, in registration order. */
export function menuBlockDefs(category: Category): BlockDef[] {
  return ALL.filter((def) => def.category === category && !def.hidden);
}

export { createAssignment } from "./assign";
export { createDraft, createEmptyDraft } from "./draft";
export { createVariable } from "./var";
export { builtinKey, findBuiltinName, isLoopDef, isNamedSlot, methodKey } from "./types";
export type { EmitContext, BlockDef, NamedSlot, Param, PyLine, RunContext, Slot } from "./types";
