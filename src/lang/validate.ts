// Every validation code, run after every edit and before every run: node ids, names, scope rules,
// jumps and returns, drafts, and calls.
// Dispatch is registry-driven: slots, `requires`, `params`, `callee`; where a statement sits and
// what it may read come from `statementScopes`.
import { getBlockDef, registryKey } from "@/blocks/registry";
import { expectedArgs } from "@/blocks/types";
import {
  NAME_PATTERN,
  RESERVED,
  type Diagnostic,
  type Name,
  type NodeId,
  type Place,
  type Program,
  type Routine,
  type Stmt,
} from "./types";
import { getSlotReading, parseSlotText } from "./drafts";
import {
  declaredBy,
  isBuiltinName,
  isDefinitionName,
  isLoop,
  isVisible,
  placeContext,
  statementScopes,
  type PlaceContext,
  type StatementScope,
} from "./scope";
import { bodyRegions, draftSlots, programIds, stmtExprs, findVariableName } from "./walk";

export function isValidName(name: string): boolean {
  return NAME_PATTERN.test(name) && !RESERVED.has(name);
}

/**
 * The code that `stmt` gives where it stands when its block definition's `requires` isn't met
 * there (`language.md`, Validation): a `break` or `continue` outside a loop, or a `return` outside
 * a function.
 */
function placementCode(
  stmt: Stmt,
  at: PlaceContext,
): "E_BREAK_OUTSIDE" | "E_RETURN_OUTSIDE" | undefined {
  const { requires } = getBlockDef(registryKey(stmt));
  if (requires === "loop" && !at.loop) return "E_BREAK_OUTSIDE";
  if (requires === "function" && !at.fn) return "E_RETURN_OUTSIDE";
  return undefined;
}

/**
 * The diagnostic that the run of statements `stmts` of one region, or a statement inside them,
 * adds when it stands at `place`, leaving out one that the statement already gives where the
 * program holds it now; undefined when the run adds none. It reads the place's loops and routine,
 * and the loops among `stmts`, without building the program that holds them there, so the block
 * menu and a drag can ask it for every connector.
 */
export function findPlacementError(
  program: Program,
  stmts: readonly Stmt[],
  place: Place,
): Diagnostic | undefined {
  const given = new Set(validate(program).map((d) => `${d.nodeId} ${d.code}`));
  const find = (run: readonly Stmt[], at: PlaceContext): Diagnostic | undefined => {
    for (const stmt of run) {
      const code = placementCode(stmt, at);
      if (code && !given.has(`${stmt.id} ${code}`)) return { nodeId: stmt.id, code, params: {} };
      const inside = { ...at, loop: at.loop || isLoop(stmt) };
      for (const region of bodyRegions(stmt)) {
        const found = find(region.stmts, inside);
        if (found) return found;
      }
    }
    return undefined;
  };
  return find(stmts, placeContext(program, place));
}

class Collector {
  readonly diagnostics: Diagnostic[] = [];
  /** Functions whose own name a diagnostic refuses: no call can name them. */
  readonly refusedDefinitions = new Set<NodeId>();

  /**
   * The names of each routine's loop variables, which no other variable of it and no function may
   * take.
   */
  private readonly loopNames = new Map<Routine, Set<Name>>();

  constructor(private readonly program: Program) {
    for (const { stmt, routine } of statementScopes(program)) {
      if (!isLoop(stmt)) continue;
      const held = this.loopNames.get(routine) ?? new Set<Name>();
      for (const declared of declaredBy(stmt)) held.add(declared.name);
      this.loopNames.set(routine, held);
    }
  }

  /** Whether a loop of `routine` has a variable named `name`. */
  private hasLoopName(routine: Routine, name: Name): boolean {
    return this.loopNames.get(routine)?.has(name) === true;
  }

  /** Whether a loop of any routine has a variable named `name`, which no function may take. */
  private hasAnyLoopName(name: Name): boolean {
    return [...this.loopNames.values()].some((names) => names.has(name));
  }

  report(
    nodeId: NodeId,
    code: Diagnostic["code"],
    params: Diagnostic["params"] = {},
    fix?: Diagnostic["fix"],
  ): void {
    this.diagnostics.push(fix ? { nodeId, code, params, fix } : { nodeId, code, params });
  }

  // ------------------------------------------------------------ ids

  ids(): void {
    const seen = new Set<NodeId>();
    for (const id of programIds(this.program)) {
      if (seen.has(id)) this.report(id, "E_DUPLICATE_ID");
      seen.add(id);
    }
  }

  // ------------------------------------------------------------ declarations

  /** Reports the name of a function; the definition is then one no call can name. */
  private refuseName(nodeId: NodeId, code: "E_BAD_NAME" | "E_DUPLICATE_NAME", name: Name): void {
    this.report(nodeId, code, { name });
    this.refusedDefinitions.add(nodeId);
  }

  declarations(): void {
    const taken = new Set<Name>(this.program.inputs.map((input) => input.name));
    // A function that takes a loop variable's name reports it, because the learner names the
    // function and can't rename the loop's variable (`language.md`, Scope, Names a definition
    // can't take).
    const claim = (name: Name, nodeId: NodeId) => {
      if (taken.has(name) || isBuiltinName(name) || this.hasAnyLoopName(name)) {
        this.refuseName(nodeId, "E_DUPLICATE_NAME", name);
      }
      taken.add(name);
    };
    for (const fn of this.program.functions) {
      if (!isValidName(fn.name)) this.refuseName(fn.id, "E_BAD_NAME", fn.name);
      const params = new Set<Name>();
      for (const param of fn.params) {
        if (!isValidName(param)) this.report(fn.id, "E_BAD_NAME", { name: param });
        if (params.has(param) || this.hasLoopName(fn.id, param)) {
          this.report(fn.id, "E_DUPLICATE_NAME", { name: param });
        }
        params.add(param);
      }
      claim(fn.name, fn.id);
    }
  }

  // ------------------------------------------------------------ statements

  /** Checks every statement in program order, each where it sits (`statementScopes`). */
  statements(): void {
    for (const scope of statementScopes(this.program)) {
      const { stmt } = scope;
      this.drafts(stmt);
      this.calls(stmt);
      this.reads(scope);
      this.control(scope);
      for (const { name } of declaredBy(stmt)) {
        if (!isValidName(name)) this.report(stmt.id, "E_BAD_NAME", { name });
        else if (this.isNameTaken(scope, name)) this.report(stmt.id, "E_DUPLICATE_NAME", { name });
      }
    }
  }

  /**
   * Whether the variable `name` that a statement declares takes a name that it can't (`language.md`,
   * Scope, Names a definition can't take). A loop's variable and any other variable keep apart, and
   * a loop's variable leaves a function of its name to report it (`declarations()`).
   */
  private isNameTaken(scope: StatementScope, name: Name): boolean {
    if (isLoop(scope.stmt)) return isBuiltinName(name) || this.isLoopNameTaken(scope, name);
    return isDefinitionName(this.program, name) || this.takesLoopName(scope, name);
  }

  /** Whether a statement declares `name` as a new variable that a loop of its routine has. */
  private takesLoopName({ routine, visible }: StatementScope, name: Name): boolean {
    return !isVisible(visible, name) && this.hasLoopName(routine, name);
  }

  /** Whether a loop's variable `name` is one that an input or a loop around it has. */
  private isLoopNameTaken({ routine, loops }: StatementScope, name: Name): boolean {
    const input = routine === "main" && this.program.inputs.some((each) => each.name === name);
    return input || loops.some((loop) => declaredBy(loop).some((d) => d.name === name));
  }

  /**
   * Reports each read of a name that no visible variable has: a loop's name, which no other
   * variable of its routine takes, read outside its loop; a name first declared inside an earlier
   * compound statement; or a name that nothing declares (`language.md`, Validation).
   */
  private reads({ stmt, routine, visible, declaredInside }: StatementScope): void {
    const bound = new Set(declaredBy(stmt).map((declared) => declared.target));
    for (const expr of stmtExprs(stmt)) {
      if (bound.has(expr)) continue;
      const name = findVariableName(expr);
      if (name === undefined || isVisible(visible, name)) continue;
      if (this.hasLoopName(routine, name)) {
        this.report(stmt.id, "E_LOOP_VARIABLE_OUTSIDE", { name });
        continue;
      }
      const compound = declaredInside.get(name);
      if (compound === undefined) this.report(stmt.id, "E_UNDEFINED", { name });
      else this.report(stmt.id, "E_DECLARE_FIRST", { name, compound }, "hoistAssign");
    }
  }

  private control({ stmt, routine, loops }: StatementScope): void {
    const code = placementCode(stmt, { loop: loops.length > 0, fn: routine !== "main" });
    if (code) this.report(stmt.id, code);
  }

  // ------------------------------------------------------------ drafts

  /**
   * Every draft of a statement, at the draft's own node (`language.md`, Expressions, Drafts): one
   * with no text as an empty slot, one whose text doesn't parse as its slot's values by the
   * parser's error, one in a target slot whose text parses as no target, and one in a slot that
   * declares `item` whose text parses as a variable.
   */
  private drafts(stmt: Stmt): void {
    for (const { slot, expr: draft, text } of draftSlots(stmt)) {
      if (text === "") {
        this.report(draft.id, "E_EMPTY_SLOT");
        continue;
      }
      const read = parseSlotText(getSlotReading(stmt, slot), text);
      if (!("error" in read)) continue;
      const { error } = read;
      if (error === "E_NOT_TARGET" || error === "E_NOT_ITEM") this.report(draft.id, error);
      else this.report(draft.id, error.code, { ...error.params, position: error.position });
    }
  }

  // ------------------------------------------------------------ calls (E_ARITY, E_UNKNOWN_CALL)

  private calls(stmt: Stmt): void {
    for (const expr of stmtExprs(stmt)) {
      const def = getBlockDef(registryKey(expr));
      const callee = def.callee?.(expr);
      if (!callee) continue;
      switch (callee.family) {
        case "builtin":
        case "method": {
          const expected = expectedArgs(def.params ?? [], callee.argc);
          if (expected !== undefined) {
            this.report(stmt.id, "E_ARITY", { name: callee.name, expected, got: callee.argc });
          }
          break;
        }
        case "function": {
          const fn = this.program.functions.find((f) => f.name === callee.name);
          if (!fn) this.report(stmt.id, "E_UNKNOWN_CALL", { name: callee.name });
          else if (fn.params.length !== callee.argc) {
            this.report(stmt.id, "E_ARITY", {
              name: callee.name,
              expected: fn.params.length,
              got: callee.argc,
            });
          }
          break;
        }
      }
    }
  }
}

type Analysis = {
  diagnostics: Diagnostic[];
  refusedDefinitions: Set<NodeId>;
};

// One Collector pass per Program object: the driver, the canvas, and the panels all ask.
// Edits are pure, so a mutated Program is never re-validated; build a new object.
const analyses = new WeakMap<Program, Analysis>();

function analyze(program: Program): Analysis {
  let analysis = analyses.get(program);
  if (!analysis) {
    const collector = new Collector(program);
    collector.ids();
    collector.declarations();
    collector.statements();
    analysis = {
      diagnostics: collector.diagnostics,
      refusedDefinitions: collector.refusedDefinitions,
    };
    analyses.set(program, analysis);
  }
  return analysis;
}

export function validate(program: Program): Diagnostic[] {
  return analyze(program).diagnostics;
}

/** A program runs only when it has no diagnostic. */
export function canRun(program: Program): boolean {
  return validate(program).length === 0;
}

/** Ids of the functions whose own name a diagnostic refuses: no call can name them. */
export function refusedDefinitions(program: Program): ReadonlySet<NodeId> {
  return analyze(program).refusedDefinitions;
}
