// BlockDef plus the runner and emitter contracts that block definitions implement.
import type {
  Expr,
  ExprType,
  Heap,
  Name,
  Kind,
  NodeId,
  Program,
  Stmt,
  StmtType,
  Value,
} from "@/lang/types";
import type { Event, Ref, RuntimeCode } from "@/runtime/types";
import type { Category } from "./categories";

/** What a call-like expression invokes; `builtin` and `method` arity comes from `params`. */
export type Callee = {
  name: Name;
  argc: number;
  family: "builtin" | "function" | "method";
};

/** A stored field its block would not write, and why. */
export type FieldFault = { field: string; message: string };

const BUILTIN = "call:";
const METHOD = "method:";

/** The registry key of the builtin `name`: `call:<name>`. */
export function builtinKey(name: string): string {
  return `${BUILTIN}${name}`;
}

/** The builtin a registry key names, or undefined for a key of another block. */
export function findBuiltinName(key: string): string | undefined {
  return key.startsWith(BUILTIN) ? key.slice(BUILTIN.length) : undefined;
}

/** The registry key of the method `name`: `method:<name>`. */
export function methodKey(name: string): string {
  return `${METHOD}${name}`;
}

/** A builtin's or method's parameter, `name` as its notation writes it. */
export type Param = { name: string; optional?: true };

/**
 * The argument count `params` expect when `got` is not one they take: the fewest when too few,
 * the most when too many; undefined when `got` fits.
 */
export function expectedArgs(params: readonly Param[], got: number): number | undefined {
  const fewest = params.filter((param) => !param.optional).length;
  if (got < fewest) return fewest;
  if (got > params.length) return params.length;
  return undefined;
}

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
 * The word written in place of a statement's slot that holds an expression, while it holds no
 * text, the same in every locale; no slot of an expression declares one, except the `obj` slot of
 * a method that declares `statement` (`blocks.md`, Notation, Drawing).
 */
type Hinted = { hint?: string };

/** One part of a block that the learner fills or edits, with the marks its role takes. */
export type Slot =
  | (Hinted & {
      name: string;
      role: "expr";
      /** It may hold no expression (`return`'s value). */
      optional?: true;
      /** Its value binds as an atom: an operation there is parenthesized (the list of an item). */
      atom?: true;
      /** The side of its operator it stands on, in a block definition with a precedence. */
      side?: Side;
      /** A loop takes its values one at a time (`each`'s `values`; `emitter.md`, Block definitions). */
      iterated?: true;
      /** The kind of a receiver, whose value line offers the variables that can take the method. */
      kind?: Kind;
      /**
       * The statement shows the expression it holds as itself, with that expression's lines,
       * label, and help (`expr`'s `expr`; `blocks.md`, Slots).
       */
      wrapped?: true;
    })
  | (Hinted & {
      name: string;
      role: "target";
      /** It declares the variable its target is (`assign`'s, a loop's). */
      binds?: true;
      /**
       * The slot whose value it stores (`assign`'s `value`, the other target of `swap`); none for
       * a loop, whose passes give the value (`blocks.md`, Slots).
       */
      stores?: string;
      /**
       * The application names the variable it holds from the block definition's `names()`, and
       * the learner never names it (`each`'s; `language.md`, Edits, Loop variables).
       */
      names?: true;
    })
  | (Hinted & { name: string; role: "exprs" })
  | { name: string; role: "name" | "body" | "literal" | "operator" };

export type SlotRole = Slot["role"];

/** A target slot whose variable the application names (`blocks.md`, Slots). */
export type NamedSlot = Extract<Slot, { role: "target" }> & { names: true };

/** Whether the application names the variable that `slot` holds, which is then no field. */
export function isNamedSlot(slot: Slot): slot is NamedSlot {
  return slot.role === "target" && slot.names === true;
}

/** The groups of the value list, in its order. */
export type ValueGroup = "values" | "conditions" | "calculate" | "items" | "compare" | "convert";

/** One entry of the value list. */
export type ValueEntry = {
  /** `""` for the block's own label and help, else `block.<key>.<name>.label` / `.help`. */
  name: string;
  group: ValueGroup;
  /** Offered after a value of these kinds, which it takes as the first expression it holds. */
  on?: readonly Kind[];
  /** Slot values set on the block's `create()` (binop `op`). */
  preset?: Record<string, unknown>;
  /** What typed in a value line inserts it. */
  typed?: string;
};

// ---------------------------------------------------------------- runner

export type RunContext = {
  program: Program;
  heap: Heap;
  eval(expr: Expr): Generator<Event, Value, void>;
  /** The place of `target`, found by its block's `locate`; its errors carry `at`. */
  locate(target: Expr, at: NodeId): Generator<Event, Ref, void>;
  /**
   * Locates `target` and reads its value (`E_UNDEFINED` at `at` for a variable never assigned),
   * with a `read` of the target for a place that is no variable.
   */
  read(target: Expr, at: NodeId): Generator<Event, { ref: Ref; value: Value }, void>;
  save(ref: Ref, value: Value): void;
  /** Locates `target`, saves `value` there, and emits its `write`, which carries `at`. */
  store(target: Expr, value: Value, at: NodeId): Generator<Event, void, void>;
  call(fn: Name, args: Value[], nodeId: NodeId): Generator<Event, Value, void>;
  fail(nodeId: NodeId, code: RuntimeCode, params?: Record<string, string | number>): never;
  /** `E_VALUE`: what `call` calls does not take a value of this type. */
  valueError(call: Expr, value: Value): never;
  /** `E_NUMBER_TEXT`: what `call` calls cannot read this text as its number. */
  textError(call: Expr, text: string): never;
  random: { int(a: number, b: number): number };
  print(line: string): void;
};

/**
 * A statement's box's effect; it runs no statement of a region. Only `return`'s gives a value, its
 * routine's (`interpreter.md`, Block definitions).
 */
export type StmtRunner = (
  block: Stmt,
  ctx: RunContext,
) => Generator<Event, Value | undefined, void>;
export type ExprRunner = (block: Expr, ctx: RunContext) => Generator<Event, Value, void>;
/** Evaluates the arguments, then gives the values one at a time (`interpreter.md`, Block definitions). */
export type ExprIterator = (
  block: Expr,
  ctx: RunContext,
) => Generator<Event, Iterator<Value>, void>;

// ---------------------------------------------------------------- emitter

/** A line, a region indented one level, or another statement's lines at this indentation. */
export type PyLine = string | { region: Stmt[] } | { stmt: Stmt; lines: PyLine[] };
export type Side = "left" | "right";
export type EmitContext = {
  expr(expr: Expr): string;
  /**
   * The value of slot `name` of `block`, parenthesized as an atom where the slot declares one, and
   * as the child on its side of the block's precedence where it declares `side`.
   */
  slot(block: Stmt | Expr, name: string): string;
  region(stmts: Stmt[]): PyLine;
  /**
   * `python()` writes the whole value of a slot that declares `iterated`; false inside it, and true
   * everywhere for `unparse` (`emitter.md`, Block definitions; Expressions).
   */
  iterated: boolean;
};

// ---------------------------------------------------------------- flow

/**
 * A block definition's part of the flow graph, by slot name (`blocks.md`, Flow): a branch's
 * condition and regions, a loop's condition and body, a loop over values' variable, values, and
 * body, whose check and take the chart writes from them; or where its edge jumps to (out of the
 * innermost loop, into its next pass, or to `End`).
 */
export type Flow =
  | { branch: { cond: string; yes: string; no: string } }
  | { loop: { cond: string; body: string } }
  | { each: { var: string; values: string; body: string } }
  | { jump: "exit" | "next" | "end" };

/** Whether `def` is a loop: its body is a loop body, where `break` and `continue` go. */
export function isLoopDef(def: BlockDef): boolean {
  return def.flow !== undefined && ("loop" in def.flow || "each" in def.flow);
}

/** An entry of a statement's block menu entries (`blocks.md`, Statements). */
export type MenuEntry = { name: string; create: () => Stmt };

// ---------------------------------------------------------------- BlockDef

export type BlockDef = {
  key: string;
  shape: "stmt" | "expr";
  /** The block menu's group of a statement that the menu lists, in menu order (`editor.md`, Block menu). */
  category?: Category;
  slots: Slot[];
  /** Builtin and method parameters in order (`expectedArgs`); notation placeholders name them. */
  params?: Param[];
  /** Emitter aliases accepted by the parser, e.g. "random.randint". */
  aliases?: string[];
  imports?: "random";
  /** Precedence of this expression; undefined = atom. */
  precedence?: (block: Expr) => number;
  /** Not in the block menu (`draft`, `expr`). */
  hidden?: boolean;
  /** An expression that the block menu also lists as a statement (`blocks.md`, Methods). */
  statement?: true;
  /** For literal blocks: the zero-like literal of the same type. */
  createZero?(block: Expr): Expr;
  /** For call-like expressions: what is called and with how many arguments. */
  callee?(block: Expr): Callee;
  /** Where the statement may appear: inside a loop, or inside a function (validation). */
  requires?: "loop" | "function";
  create(): Stmt | Expr;
  /**
   * A statement's entries of the block menu, when it has more than one; label and help
   * `block.<key>.<name>.label` / `.help`.
   */
  menu?: readonly MenuEntry[];
  /** A statement's: absent where its `flow` has no box that does an effect (`blocks.md`, Flow). */
  run?: StmtRunner | ExprRunner;
  python(block: Stmt | Expr, ctx: EmitContext): PyLine[] | string;
  /** The block's notation with `{slot}` placeholders, the same in every locale (Notation). */
  notation(block: Stmt | Expr): string;
  /**
   * A statement's, or a method's that declares `statement`: the lines of the block editor below
   * its caption line, each a notation with a placeholder for each slot, or for each parameter of a
   * method, that writes the step as Python writes it, its keyword included (`blocks.md`, Editor
   * lines).
   */
  lines?: readonly string[];
  /**
   * Which of a stored block's fields no edit could have written (an operator, a number's text),
   * and why; undefined when its block would make them.
   */
  fieldsError?(fields: Readonly<Record<string, unknown>>): FieldFault | undefined;
  /** The notation's text of a `literal` or an `operator` slot; default `String(block[slot])`. */
  text?(block: Stmt | Expr, slot: string): string;
  /** A statement's part of the flow graph; absent = one box with the notation. */
  flow?: Flow;
  /** The kind of the expression, given the kinds of the expressions inside it. */
  yields?: (block: Expr, findKind: (expr: Expr) => Kind | undefined) => Kind | undefined;
  /** A loop's: the names the application gives its variable (`blocks.md`, Slots). */
  names?: (block: Stmt) => readonly [Name, ...Name[]];
  /** A builtin's: the kind of each value that a loop takes from it (`language.md`, Kinds). */
  items?: Kind;
  /** A builtin's: its values one at a time, where an `iterated` slot holds it. */
  iterate?: ExprIterator;
  /** The entries of the value list. */
  entries?: readonly ValueEntry[];
  /**
   * A target's place: evaluates the target's expressions, the container before its position, and
   * gives the place, its errors at `at`. A block with `locate` is a target.
   */
  locate?(block: Expr, ctx: RunContext, at: NodeId): Generator<Event, Ref, void>;
};

type TypedStmt<K extends StmtType> = Extract<Stmt, { type: K }>;
type TypedExpr<K extends ExprType> = Extract<Expr, { type: K }>;

type Generic =
  | "shape"
  | "create"
  | "run"
  | "python"
  | "notation"
  | "text"
  | "yields"
  | "locate"
  | "iterate";

type StmtDef<K extends StmtType> = Omit<BlockDef, Generic | "lines" | "names" | "menu"> & {
  /** Every statement declares its lines, none for one with no slot to fill. */
  lines: readonly string[];
  create(): TypedStmt<K>;
  names?: (block: TypedStmt<K>) => readonly [Name, ...Name[]];
  menu?: ReadonlyArray<{ name: string; create: () => TypedStmt<K> }>;
  run?(block: TypedStmt<K>, ctx: RunContext): Generator<Event, Value | undefined, void>;
  python(block: TypedStmt<K>, ctx: EmitContext): PyLine[];
  notation(block: TypedStmt<K>): string;
  text?(block: TypedStmt<K>, slot: string): string;
};

type ExprDef<K extends ExprType> = Omit<BlockDef, Generic> & {
  create(): TypedExpr<K>;
  run(block: TypedExpr<K>, ctx: RunContext): Generator<Event, Value, void>;
  python(block: TypedExpr<K>, ctx: EmitContext): string;
  notation(block: TypedExpr<K>): string;
  text?(block: TypedExpr<K>, slot: string): string;
  yields?(block: TypedExpr<K>, findKind: (expr: Expr) => Kind | undefined): Kind | undefined;
  locate?(block: TypedExpr<K>, ctx: RunContext, at: NodeId): Generator<Event, Ref, void>;
  iterate?(block: TypedExpr<K>, ctx: RunContext): Generator<Event, Iterator<Value>, void>;
};

export function defineStmt<K extends StmtType>(def: StmtDef<K>): BlockDef {
  return { shape: "stmt", ...def } as unknown as BlockDef;
}

export function defineExpr<K extends ExprType>(def: ExprDef<K>): BlockDef {
  return { shape: "expr", ...def } as unknown as BlockDef;
}
