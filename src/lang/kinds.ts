// What the value list and the name list know of a value before the program runs: an
// expression's kind from its block's `yields`, and a variable's from every value that the program
// puts into it, found in rounds (`language.md`, Kinds).
// Registry-driven.
import { getBlockDef, registryKey } from "@/blocks/registry";
import { isFloatData } from "./data";
import { declarationsUnder, targetVariables } from "./scope";
import type { Data, Expr, Name, Kind, Program, Routine, Stmt } from "./types";
import { allExprs, allStmts, findVariableName, getRoutineDef, isExpr, routineStmts } from "./walk";

/** The kind of a value written as Data. */
export function dataKind(data: Data): Kind {
  if (typeof data === "number") return "number";
  if (typeof data === "string") return "text";
  if (typeof data === "boolean") return "truefalse";
  if (data === null) return "none";
  if (Array.isArray(data)) return "list";
  return isFloatData(data) ? "number" : "dict";
}

export type Kinds = ReadonlyMap<Name, Kind>;

/** The kind of `expr`, its variables' kinds being `variables`; undefined when it cannot be told. */
export function exprKind(expr: Expr, variables: Kinds): Kind | undefined {
  const name = findVariableName(expr);
  if (name !== undefined) return variables.get(name);
  return getBlockDef(registryKey(expr)).yields?.(expr, (inner) => exprKind(inner, variables));
}

/**
 * The kind of each value that a loop takes from the values its `iterated` slot holds: the `items`
 * of a builtin's block definition (a number for `range(...)`), or a text for a text; undefined for
 * a list, whose items have no kind (`language.md`, Kinds).
 */
function itemsKind(loop: Stmt, variables: Kinds): Kind | undefined {
  const values = iteratedValues(loop);
  if (!values) return undefined;
  if (exprKind(values, variables) === "text") return "text";
  return getBlockDef(registryKey(values)).items;
}

/**
 * One value that the program puts into the variable `name`: its kind, by the variables' kinds,
 * once every variable it reads (`reads`) is decided.
 */
type Put = { name: Name; reads: readonly Name[]; kind: (variables: Kinds) => Kind | undefined };

/** The names of the variables that `expr` reads. */
function readNames(expr: Expr): Name[] {
  return [...allExprs(expr)].flatMap((each) => findVariableName(each) ?? []);
}

/**
 * Every value that a routine puts into its variables (`language.md`, Kinds): an input's declared
 * kind, a parameter's call, which has no kind, a target slot's stored value (`stores`), such as an
 * assignment's value or the other target of a `swap`, and each value that a loop's values give.
 */
function routinePuts(program: Program, routine: Routine): Put[] {
  const def = getRoutineDef(program, routine);
  const puts: Put[] = [];
  if (def === "main") {
    for (const { name, kind } of program.inputs) puts.push({ name, reads: [], kind: () => kind });
  } else {
    for (const name of def.params) puts.push({ name, reads: [], kind: () => undefined });
  }
  for (const stmt of allStmts(routineStmts(program, def))) {
    for (const { name, stores, binds } of targetVariables(stmt)) {
      if (stores)
        puts.push({ name, reads: readNames(stores), kind: (known) => exprKind(stores, known) });
      else if (binds) {
        // A binding slot that stores no slot is a loop's: each pass gives it one of the values.
        // A builtin's values give its `items` whatever it reads, such as a number for `range(n)`.
        const values = iteratedValues(stmt);
        const items = values && getBlockDef(registryKey(values)).items;
        const reads = values && items === undefined ? readNames(values) : [];
        puts.push({ name, reads, kind: (known) => itemsKind(stmt, known) });
      }
    }
  }
  return puts;
}

/** The expression that a loop's `iterated` slot holds, whose values it takes one at a time. */
function iteratedValues(loop: Stmt): Expr | undefined {
  const slot = getBlockDef(registryKey(loop)).slots.find(
    (each) => each.role === "expr" && each.iterated,
  );
  const values = slot && (loop as unknown as Record<string, unknown>)[slot.name];
  return isExpr(values) ? values : undefined;
}

/**
 * The kind of each variable of `puts`, in rounds: each round decides a variable's kind, or that it
 * has none (`null`), from its values whose reads the round before decided. When a round changes no
 * decision, every variable still undecided has none, and the rounds go on with every value. A
 * round that would give a decided variable another kind decides that it has none, so the rounds
 * end.
 */
function decideKinds(puts: readonly Put[]): Map<Name, Kind> {
  const byName = new Map<Name, Put[]>();
  for (const put of puts) byName.set(put.name, [...(byName.get(put.name) ?? []), put]);
  const decided = new Map<Name, Kind | null>();
  const known = () => {
    const kinds = new Map<Name, Kind>();
    for (const [name, kind] of decided) if (kind !== null) kinds.set(name, kind);
    return kinds;
  };
  const isUndecided = (name: Name) => byName.has(name) && !decided.has(name);
  for (;;) {
    const variables = known();
    const changes = new Map<Name, Kind | null>();
    for (const [name, values] of byName) {
      const kinds = values
        .filter((put) => !put.reads.some(isUndecided))
        .map((put) => put.kind(variables));
      if (kinds.length === 0) continue;
      const [first] = kinds;
      let kind = first !== undefined && kinds.every((each) => each === first) ? first : null;
      const before = decided.get(name);
      if (before !== undefined && before !== kind) kind = null;
      if (before !== kind) changes.set(name, kind);
    }
    if (changes.size === 0) {
      const undecided = [...byName.keys()].filter(isUndecided);
      if (undecided.length === 0) return variables;
      for (const name of undecided) changes.set(name, null);
    }
    for (const [name, kind] of changes) decided.set(name, kind);
  }
}

const memo = new WeakMap<Program, Map<Routine, Kinds>>();

/** The kinds of the variables of `main` or of one function, by its id. */
export function variableKinds(program: Program, routine: Routine): Kinds {
  let routines = memo.get(program);
  if (!routines) {
    routines = new Map();
    memo.set(program, routines);
  }
  let kinds = routines.get(routine);
  if (!kinds) {
    kinds = decideKinds(routinePuts(program, routine));
    routines.set(routine, kinds);
  }
  return kinds;
}

/**
 * The assignment that first sets each assigned variable of `main` or of one function. A loop's
 * variable is set by its loop, which `findVisibleLoop()` gives where the variable is visible.
 */
export function firstSetters(program: Program, routine: Routine): ReadonlyMap<Name, Stmt> {
  const setters = new Map<Name, Stmt>();
  const stmts = routineStmts(program, getRoutineDef(program, routine));
  for (const { name, stores, stmt } of declarationsUnder(stmts)) {
    if (stores !== undefined && !setters.has(name)) setters.set(name, stmt);
  }
  return setters;
}
