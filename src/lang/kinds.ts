// What the value list and the name list know of a value before the program runs: an
// expression's kind from its block's `yields`, and a variable's from every value that the program
// puts into it, found in rounds, each loop's variable apart from the others (`language.md`, Kinds).
// Registry-driven.
import { getBlockDef, registryKey } from "@/blocks/registry";
import { isFloatData } from "./data";
import {
  declarationsUnder,
  findVariable,
  findVisibleNames,
  getHoldingRoutine,
  targetVariables,
  type Variable,
} from "./scope";
import type { Data, Expr, Name, Kind, NodeId, Program, Routine, Stmt } from "./types";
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
 * One value that the program puts into a variable: its kind, by the kinds of the names that the
 * value reads, once every variable that it reads (`reads`) is decided.
 */
type Put = {
  variable: Variable;
  reads: ReadonlyMap<Name, Variable>;
  kind: (names: Kinds) => Kind | undefined;
};

/** The variables that `expr` reads in the slots of statement `at`, by their names. */
function readVariables(program: Program, at: NodeId, expr: Expr): Map<Name, Variable> {
  const reads = new Map<Name, Variable>();
  for (const each of allExprs(expr)) {
    const name = findVariableName(each);
    if (name !== undefined) reads.set(name, findVariable(program, at, name));
  }
  return reads;
}

/**
 * Every value that a routine puts into its variables (`language.md`, Kinds): an input's declared
 * kind, a parameter's call, which has no kind, a target slot's stored value (`stores`), such as an
 * assignment's value or the other target of a `swap`, and each value that a loop's values give to
 * that loop's variable.
 */
function routinePuts(program: Program, routine: Routine): Put[] {
  const def = getRoutineDef(program, routine);
  const puts: Put[] = [];
  const none = new Map<Name, Variable>();
  if (def === "main") {
    for (const { name, kind } of program.inputs) {
      puts.push({ variable: name, reads: none, kind: () => kind });
    }
  } else {
    for (const name of def.params)
      puts.push({ variable: name, reads: none, kind: () => undefined });
  }
  for (const stmt of allStmts(routineStmts(program, def))) {
    for (const { name, stores, binds } of targetVariables(stmt)) {
      if (stores) {
        const variable = findVariable(program, stmt.id, name);
        const reads = readVariables(program, stmt.id, stores);
        puts.push({ variable, reads, kind: (names) => exprKind(stores, names) });
      } else if (binds) {
        // A binding slot that stores no slot is a loop's, whose variable is its own: each pass
        // gives it one of the values. A builtin's values give its `items` whatever they read, such
        // as a number for `range(n)`.
        const values = iteratedValues(stmt);
        const items = values && getBlockDef(registryKey(values)).items;
        const reads =
          values && items === undefined ? readVariables(program, stmt.id, values) : none;
        puts.push({ variable: stmt, reads, kind: (names) => itemsKind(stmt, names) });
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
function decideKinds(puts: readonly Put[]): Map<Variable, Kind> {
  const byVariable = new Map<Variable, Put[]>();
  for (const put of puts) {
    byVariable.set(put.variable, [...(byVariable.get(put.variable) ?? []), put]);
  }
  const decided = new Map<Variable, Kind | null>();
  const isUndecided = (variable: Variable) => byVariable.has(variable) && !decided.has(variable);
  /** The kinds of the names that `put` reads, by what is decided. */
  const namesOf = (put: Put) => {
    const names = new Map<Name, Kind>();
    for (const [name, variable] of put.reads) {
      const kind = decided.get(variable);
      if (kind) names.set(name, kind);
    }
    return names;
  };
  for (;;) {
    const changes = new Map<Variable, Kind | null>();
    for (const [variable, values] of byVariable) {
      const kinds = values
        .filter((put) => ![...put.reads.values()].some(isUndecided))
        .map((put) => put.kind(namesOf(put)));
      if (kinds.length === 0) continue;
      const [first] = kinds;
      let kind = first !== undefined && kinds.every((each) => each === first) ? first : null;
      const before = decided.get(variable);
      if (before !== undefined && before !== kind) kind = null;
      if (before !== kind) changes.set(variable, kind);
    }
    if (changes.size === 0) {
      const undecided = [...byVariable.keys()].filter(isUndecided);
      if (undecided.length === 0) break;
      for (const variable of undecided) changes.set(variable, null);
    }
    for (const [variable, kind] of changes) decided.set(variable, kind);
  }
  const kinds = new Map<Variable, Kind>();
  for (const [variable, kind] of decided) if (kind !== null) kinds.set(variable, kind);
  return kinds;
}

const memo = new WeakMap<Program, Map<Routine, ReadonlyMap<Variable, Kind>>>();

/** The kind of each variable of `main` or of one function, by its id, that has one. */
function variableKinds(program: Program, routine: Routine): ReadonlyMap<Variable, Kind> {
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
 * The kind of each variable name of statement `id`'s routine that has one, as the slots of the
 * statement read it: each visible name names the variable that `findVariable()` gives, so inside
 * a loop its variable's kind is that loop's, or none when that loop's variable has none, and any
 * other name its routine's variable.
 */
export function kindsAt(program: Program, id: NodeId): Kinds {
  const kinds = variableKinds(program, getHoldingRoutine(program, id));
  const names = new Map<Name, Kind>();
  for (const [variable, kind] of kinds) if (typeof variable === "string") names.set(variable, kind);
  for (const name of findVisibleNames(program, id) ?? []) {
    const kind = kinds.get(findVariable(program, id, name));
    if (kind) names.set(name, kind);
    else names.delete(name);
  }
  return names;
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
