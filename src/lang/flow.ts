// The flow graph of a routine (`language.md`, Flow graph): its chart nodes in order, the edges
// between them, and the regions that nest them, from each statement's block definition's `flow`.
// The chart draws it and, once the runner walks it, every run takes its edges. Built once per
// `Program` and routine.
import { getBlockDef, registryKey } from "@/blocks/registry";
import type { Flow } from "@/blocks/types";
import type {
  ChartNode,
  ChartNodeId,
  FlowEdge,
  FlowGraph,
  FlowPart,
  FlowRegion,
  Program,
  Routine,
  Stmt,
} from "./types";
import { bodyRegions, getRoutineDef, routineStmts } from "./walk";

/** An edge that waits for the chart node it leads to: what follows the part it leaves. */
type Open = Omit<FlowEdge, "to">;
/** The innermost loop around a statement: where its `break` and `continue` lead. */
type Loop = { top: ChartNodeId; exit: ChartNodeId };
/** A statement's part of its region, and the edges that leave it for what follows. */
type Built = { part: FlowPart; open: Open[] };
export type Jump = Extract<Flow, { jump: unknown }>["jump"];

const getFlow = (stmt: Stmt): Flow | undefined => getBlockDef(registryKey(stmt)).flow;

/**
 * Where a statement jumps: `End` for `jump` `end`, its loop's exit or top for `exit` or `next`;
 * undefined for a statement that isn't a jump, or a `break` or `continue` outside every loop,
 * which is a box as a statement without `flow` is (`chart.md`, Shapes).
 */
export function findJump(stmt: Stmt, inLoop: boolean): Jump | undefined {
  const flow = getFlow(stmt);
  if (!flow || !("jump" in flow)) return undefined;
  return flow.jump === "end" || inLoop ? flow.jump : undefined;
}

type Branch = Extract<Flow, { branch: unknown }>["branch"];

/** The slots of a branch's condition and its two regions; undefined for any other statement. */
export function findBranch(stmt: Stmt): Branch | undefined {
  const flow = getFlow(stmt);
  return flow && "branch" in flow ? flow.branch : undefined;
}

const slotStmts = (stmt: Stmt, slot: string): Stmt[] =>
  bodyRegions(stmt).find((region) => region.slot === slot)?.stmts ?? [];

/**
 * Whether nothing flows out of the end of `stmts`: its last statement is a jump, or a branch whose
 * two regions end in a jump (`language.md`, Flow graph, Edges).
 */
export function endsInJump(stmts: readonly Stmt[], inLoop: boolean): boolean {
  const last = stmts.at(-1);
  if (last === undefined) return false;
  if (findJump(last, inLoop) !== undefined) return true;
  const branch = findBranch(last);
  if (!branch) return false;
  const { yes, no } = branch;
  return endsInJump(slotStmts(last, yes), inLoop) && endsInJump(slotStmts(last, no), inLoop);
}

class Builder {
  readonly nodes: ChartNode[] = [];
  readonly edges: FlowEdge[] = [];
  /** The jumps to `End`, whose id comes last. */
  readonly toEnd: ChartNodeId[] = [];

  node(block: ChartNode["block"], part: ChartNode["part"], shape: ChartNode["shape"]) {
    const id = this.nodes.length;
    this.nodes.push({ id, block, part, shape });
    return id;
  }

  join(open: readonly Open[], to: ChartNodeId): void {
    for (const edge of open) this.edges.push({ ...edge, to });
  }

  region(stmts: readonly Stmt[], open: Open[], loop: Loop | undefined) {
    const region: FlowRegion = [];
    let flowing = open;
    for (const stmt of stmts) {
      const built = this.statement(stmt, flowing, loop);
      region.push(built.part);
      flowing = built.open;
    }
    return { region, open: flowing };
  }

  private statement(stmt: Stmt, open: Open[], loop: Loop | undefined): Built {
    const flow = getFlow(stmt);
    if (flow && "branch" in flow) return this.branch(stmt, flow.branch, open, loop);
    if (flow && "loop" in flow) return this.loop(stmt, "cond", flow.loop.body, open);
    if (flow && "each" in flow) return this.loop(stmt, "check", flow.each.body, open);
    const box = this.node(stmt.id, "stmt", "box");
    this.join(open, box);
    const part = { node: box };
    switch (findJump(stmt, loop !== undefined)) {
      case "end":
        this.toEnd.push(box);
        return { part, open: [] };
      case "exit":
        if (loop) this.join([{ from: box }], loop.exit);
        return { part, open: [] };
      case "next":
        if (loop) this.join([{ from: box, back: true }], loop.top);
        return { part, open: [] };
      case undefined:
        return { part, open: [{ from: box }] };
    }
  }

  /** A diamond, its two regions, and their merge, which no edge would reach when both jump. */
  private branch(
    stmt: Stmt,
    slots: { yes: string; no: string },
    open: Open[],
    loop: Loop | undefined,
  ): Built {
    const yesStmts = slotStmts(stmt, slots.yes);
    const noStmts = slotStmts(stmt, slots.no);
    const inLoop = loop !== undefined;
    const cond = this.node(stmt.id, "cond", "diamond");
    const merge =
      endsInJump(yesStmts, inLoop) && endsInJump(noStmts, inLoop)
        ? undefined
        : this.node(stmt.id, "merge", "junction");
    this.join(open, cond);
    const yes = this.region(yesStmts, [{ from: cond, label: "yes" }], loop);
    const no = this.region(noStmts, [{ from: cond, label: "no" }], loop);
    const branch = { cond, yes: yes.region, no: no.region };
    if (merge === undefined) return { part: { branch }, open: [] };
    this.join([...yes.open, ...no.open], merge);
    return { part: { branch: { ...branch, merge } }, open: [{ from: merge }] };
  }

  /**
   * A loop: its top, its diamond (`cond`) or its check and take (`check`), its body, which ends in
   * a back edge to the top, and its exit, which its `No` and its `break`s reach.
   */
  private loop(stmt: Stmt, asks: "cond" | "check", slot: string, open: Open[]): Built {
    const top = this.node(stmt.id, "top", "junction");
    const check = this.node(stmt.id, asks, "diamond");
    const take = asks === "check" ? this.node(stmt.id, "take", "box") : undefined;
    const exit = this.node(stmt.id, "exit", "junction");
    this.join(open, top);
    this.join([{ from: top }], check);
    let into: Open = { from: check, label: "yes" };
    if (take !== undefined) {
      this.join([into], take);
      into = { from: take };
    }
    const body = this.region(slotStmts(stmt, slot), [into], { top, exit });
    this.join(
      body.open.map((edge) => ({ ...edge, back: true as const })),
      top,
    );
    this.join([{ from: check, label: "no" }], exit);
    const part = { top, check, ...(take !== undefined && { take }), body: body.region, exit };
    return { part: { loop: part }, open: [{ from: exit }] };
  }
}

const graphs = new WeakMap<Program, Map<Routine, FlowGraph>>();

/**
 * The flow graph of `routine`: `Start`, `main`'s Input chart nodes, the statements' chart nodes
 * in program order, each compound statement's own before its regions', and `End`. Throws for a
 * routine that names no function.
 */
export function toFlowGraph(program: Program, routine: Routine): FlowGraph {
  let routines = graphs.get(program);
  if (!routines) {
    routines = new Map();
    graphs.set(program, routines);
  }
  const found = routines.get(routine);
  if (found) return found;
  const def = getRoutineDef(program, routine);
  const builder = new Builder();
  const start = builder.node(def === "main" ? null : def.id, "start", "terminal");
  let open: Open[] = [{ from: start }];
  for (let count = def === "main" ? program.inputs.length : 0; count > 0; count -= 1) {
    const input = builder.node(null, "input", "input");
    builder.join(open, input);
    open = [{ from: input }];
  }
  const body = builder.region(routineStmts(program, def), open, undefined);
  const end = builder.node(null, "end", "terminal");
  builder.join(body.open, end);
  builder.join(
    builder.toEnd.map((from) => ({ from })),
    end,
  );
  const graph = { nodes: builder.nodes, edges: builder.edges, region: body.region };
  routines.set(routine, graph);
  return graph;
}
