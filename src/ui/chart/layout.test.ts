// layout() places every chart node of every challenge solution without overlap; loops and branches
// take their shapes. Synthetic programs cover the nestings no challenge has yet.
import { caseInputs } from "@/challenges/cases";
import { describe, expect, it } from "vitest";
import { CHALLENGES } from "@/challenges";
import { toFlowGraph } from "@/lang/flow";
import type { ChartNode, ChartNodeId, FlowEdge, Program, Routine, Stmt } from "@/lang/types";
import { allStmts, getRoutineDef, bodyRegions, routineStmts } from "@/lang/walk";
import { getBlockDef, registryKey } from "@/blocks/registry";
import { ast, createTestId } from "@/blocks/testing";
import {
  ARROW,
  estimatedWidth,
  LINE,
  rightOfAxis,
  toJoins,
  type ChartEdge,
  type ChartLayout,
  type PlacedNode,
  type Measure,
} from "./layout";
import { CHART_TEXT, joinSpans } from "./text";
import { getChartNode, getLayout } from "./testing";

const { assign, num, str, bin, v, print, each, range, while_, if_, ret, brk, cont, program } = ast;

const wideMeasure: Measure = (span) => span.text.length * 14.4;

const createLessThan = (name: string, n: number) => bin("<", v(name), num(n));
const createIfChain = (depth: number): Stmt =>
  if_(
    createLessThan("x", depth),
    [print(num(depth))],
    depth > 1 ? [createIfChain(depth - 1)] : [print(str("else"))],
  );

const createFunction = (name: string, body: Stmt[]) => ({
  id: createTestId(),
  name,
  params: ["x"],
  body,
});

const SYNTHETIC: Array<[string, Program]> = [
  ["an empty main", program([])],
  ["one statement", program([print(str("hi"))])],
  [
    "a for in a for with an if/else and a statement after the inner loop",
    program([
      each("i", range(num(3)), [
        each("j", range(v("i")), [if_(createLessThan("j", 1), [print(v("j"))], [print(v("i"))])]),
        print(str("row")),
      ]),
    ]),
  ],
  [
    "a while in a Yes region with a for in the No region",
    program([
      assign("x", num(0)),
      if_(
        createLessThan("x", 3),
        [while_(createLessThan("x", 3), [assign("x", bin("+", v("x"), num(1)))]), print(v("x"))],
        [each("k", range(num(2)), [print(v("k"))])],
      ),
      print(str("after")),
    ]),
  ],
  [
    "every region empty",
    program([
      assign("x", num(0)),
      if_(createLessThan("x", 1), []),
      while_(createLessThan("x", 0), []),
      each("i", range(num(2)), []),
    ]),
  ],
  ["an else-if chain five deep", program([assign("x", num(2)), createIfChain(5)])],
  [
    "an if inside a Yes region, and a loop ending a Yes region",
    program([
      assign("x", num(0)),
      if_(createLessThan("x", 5), [
        if_(createLessThan("x", 2), [print(str("small"))]),
        while_(createLessThan("x", 1), []),
      ]),
    ]),
  ],
  [
    "a long sentence three levels deep",
    program([
      each("i", range(num(2)), [
        if_(createLessThan("i", 1), [while_(createLessThan("i", 0), [print(str("x".repeat(80)))])]),
      ]),
    ]),
  ],
  [
    "break and continue in a for, with a print after them",
    program([
      each("i", range(num(9)), [
        if_(createLessThan("i", 2), [cont()]),
        if_(createLessThan("i", 5), [], [brk()]),
        print(str("go on")),
      ]),
      print(str("after")),
    ]),
  ],
  [
    "break and continue in a while, and a while ending in break",
    program([
      assign("i", num(0)),
      while_(createLessThan("i", 9), [
        assign("i", bin("+", v("i"), num(1))),
        if_(createLessThan("i", 2), [cont()]),
        if_(createLessThan("i", 5), [print(v("i"))], [brk()]),
      ]),
      while_(createLessThan("i", 20), [assign("i", bin("+", v("i"), num(1))), brk()]),
    ]),
  ],
  [
    "a continue and a break in nested loops",
    program([
      each("i", range(num(3)), [
        while_(createLessThan("i", 2), [cont()]),
        each("j", range(num(2)), [if_(createLessThan("j", 1), [brk()])]),
      ]),
    ]),
  ],
];

const returning = createFunction("find", [
  if_(
    createLessThan("x", 0),
    [each("i", range(v("x")), [if_(createLessThan("i", 2), [ret(v("i"))])])],
    [ret(num(0))],
  ),
  while_(createLessThan("x", 9), [ret(v("x"))]),
  ret(num(-1)),
]);
const bothReturn = createFunction("sign", [
  if_(createLessThan("x", 0), [ret(num(-1))], [ret(num(1))]),
]);

type Case = { name: string; program: Program; routine: Routine };
const CASES: Case[] = [
  ...CHALLENGES.map((challenge) => ({
    name: challenge.id,
    program: challenge.solution,
    routine: "main" as const,
  })),
  ...SYNTHETIC.map(([name, p]) => ({ name, program: p, routine: "main" as const })),
  {
    name: "returns in a loop in an if",
    program: program([], { functions: [returning] }),
    routine: returning.id,
  },
  {
    name: "both regions return",
    program: program([], { functions: [bothReturn] }),
    routine: bothReturn.id,
  },
];

const caseBody = (c: Case): Stmt[] => routineStmts(c.program, getRoutineDef(c.program, c.routine));

const lay = (c: Case, measure: Measure): ChartLayout =>
  getLayout(c.program, {
    routine: c.routine,
    inputs: caseInputs(c.program, 0),
    measure,
  });

/** A Return, or a jump (every jump of these cases is inside a loop): no edge to the next chart node. */
const leaves = (stmt: Stmt): boolean => {
  const { flow } = getBlockDef(registryKey(stmt));
  return flow !== undefined && "jump" in flow;
};

/** Something flows out of the bottom of the statement: not a Return or jump, nor a branch whose regions all leave. */
function flows(stmt: Stmt): boolean {
  const form = getBlockDef(registryKey(stmt)).flow;
  if (!form || "jump" in form) return !leaves(stmt);
  if (!("branch" in form)) return true; // a loop's No edge
  return bodyRegions(stmt).some((region) => {
    const final = region.stmts.at(-1);
    return final === undefined || flows(final);
  });
}

const byId = (chart: ChartLayout) => new Map(chart.nodes.map((node) => [node.id, node]));
const center = (node: PlacedNode) => node.x + node.w / 2;
/** Where an edge from above reaches a chart node: the middle of its top. */
const entryOf = (node: PlacedNode) => ({ x: center(node), y: node.y });

type Box = { x: number; y: number; w: number; h: number };

/**
 * The box a diamond's condition takes on the diamond's right, from its first line to its last
 * and on through the marks' column, 16 px from the longest line and 16 px wide; none for another
 * chart node.
 */
function findTextBox(node: PlacedNode): Box | undefined {
  if (node.shape !== "diamond" || node.spans.length === 0) return undefined;
  // The space that ends a line takes no room.
  const drawn = node.spans.filter((span) => span.text.trim() !== "");
  const left = Math.min(...drawn.map((span) => node.x + span.dx));
  const right = Math.max(...drawn.map((span) => node.x + span.dx + span.w)) + 32;
  const middle = node.y + node.h / 2;
  const top = middle + Math.min(...node.spans.map((span) => span.dy)) - LINE / 2;
  const bottom = middle + Math.max(...node.spans.map((span) => span.dy)) + LINE / 2;
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** How much longer the edge into a chart node is: 20 px for each line of its text past the first. */
const rise = (node: PlacedNode) =>
  node.shape === "diamond" ? LINE * (new Set(node.spans.map((span) => span.dy)).size - 1) : 0;

/** A chart node's box and its text's box. */
function boxes(node: PlacedNode): Box[] {
  const text = findTextBox(node);
  return text ? [node, text] : [node];
}

function rectsOverlap(a: Box, b: Box, inflate: number): boolean {
  return (
    a.x - inflate < b.x + b.w + inflate &&
    b.x - inflate < a.x + a.w + inflate &&
    a.y - inflate < b.y + b.h + inflate &&
    b.y - inflate < a.y + a.h + inflate
  );
}

/** An axis-parallel segment meets the interior of `node` (a chart node's box) shrunk by 1 px. */
function crosses(a: { x: number; y: number }, b: { x: number; y: number }, node: Box) {
  if (node.w === 0) return false;
  const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  return x1 > node.x + 1 && x0 < node.x + node.w - 1 && y1 > node.y + 1 && y0 < node.y + node.h - 1;
}

/** A loop's back edges: those into its top from below; the edge from above enters the loop. */
function backEdges(chart: ChartLayout, top: PlacedNode): ChartEdge[] {
  const ys = new Map(chart.nodes.map((node) => [node.id, node.y]));
  return chart.edges.filter((edge) => {
    if (edge.to !== top.id) return false;
    const y = ys.get(edge.from);
    if (y === undefined) throw new Error(`no chart node ${edge.from}`);
    return y > top.y;
  });
}

/** The box around a segment, inflated by 1 px so that `crosses()` finds a point on it. */
function toBox(a: { x: number; y: number }, b: { x: number; y: number }): Box {
  const x = Math.min(a.x, b.x) - 2;
  const y = Math.min(a.y, b.y) - 2;
  return { x, y, w: Math.abs(b.x - a.x) + 4, h: Math.abs(b.y - a.y) + 4 };
}

function segments(edge: ChartEdge) {
  return edge.points.slice(1).map((point, i) => [edge.points[i] ?? point, point] as const);
}

describe.each([
  ["an estimated measure", estimatedWidth],
  ["a measure twice as wide", wideMeasure],
] as const)("layout with %s", (_, measure) => {
  it.each(CASES.map((c) => [c.name, c] as const))(
    "%s: every node placed once, inside the chart",
    (_n, c) => {
      const chart = lay(c, measure);
      const nodes = byId(chart);
      expect(nodes.size).toBe(chart.nodes.length);
      expect(chart.nodes[0]?.part).toBe("start");
      expect(chart.nodes.at(-1)?.part).toBe("end");
      // Each chart node of the flow graph, and no other.
      const placed = chart.nodes
        .map(({ id, block, part, shape }) => ({ id, block, part, shape }))
        .toSorted((a, b) => a.id - b.id);
      expect(placed).toEqual(toFlowGraph(c.program, c.routine).nodes);
      for (const box of chart.nodes.flatMap(boxes)) {
        expect(box.x).toBeGreaterThanOrEqual(-1e-9);
        expect(box.x + box.w).toBeLessThanOrEqual(chart.width + 1e-9);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.h).toBeLessThanOrEqual(chart.height);
      }
      for (const edge of chart.edges) {
        for (const point of [...edge.points, edge.anchor]) {
          expect(point.x).toBeGreaterThanOrEqual(0);
          expect(point.x).toBeLessThanOrEqual(chart.width);
          expect(point.y).toBeLessThanOrEqual(chart.height);
        }
      }
    },
  );

  it.each(CASES.map((c) => [c.name, c] as const))(
    "%s: no two nodes overlap, a diamond's text included",
    (_n, c) => {
      const drawn = lay(c, measure).nodes.filter((node) => node.w > 0);
      for (const [i, a] of drawn.entries()) {
        for (const b of drawn.slice(i + 1)) {
          for (const boxA of boxes(a)) {
            for (const boxB of boxes(b))
              expect(rectsOverlap(boxA, boxB, 4), `${a.id} / ${b.id}`).toBe(false);
          }
        }
      }
    },
  );

  it.each(CASES.map((c) => [c.name, c] as const))(
    "%s: edges are orthogonal, join their nodes, and cross no other node",
    (_n, c) => {
      const chart = lay(c, measure);
      const nodes = byId(chart);
      expect(new Set(chart.edges.map((edge) => edge.id)).size).toBe(chart.edges.length);
      for (const edge of chart.edges) {
        const from = nodes.get(edge.from);
        const to = nodes.get(edge.to);
        expect(from && to, edge.id).toBeTruthy();
        expect(edge.points.length).toBeGreaterThanOrEqual(2);
        for (const [a, b] of segments(edge)) {
          expect(a.x === b.x || a.y === b.y, edge.id).toBe(true);
          for (const node of chart.nodes) {
            if (node.id !== edge.from && node.id !== edge.to) {
              expect(crosses(a, b, node), `${edge.id} through ${node.id}`).toBe(false);
            }
            const text = findTextBox(node);
            if (text)
              expect(crosses(a, b, text), `${edge.id} through ${node.id}'s text`).toBe(false);
          }
        }
        for (const node of chart.nodes) {
          expect(crosses(edge.anchor, edge.anchor, node), `anchor of ${edge.id}`).toBe(false);
        }
        const [first, final] = [edge.points[0], edge.points.at(-1)];
        if (from && first)
          expect(isOnBorder(first, from), `${edge.id} leaves ${from.id}`).toBe(true);
        if (to && final) expect(isOnBorder(final, to), `${edge.id} reaches ${to.id}`).toBe(true);
      }
    },
  );

  it.each(CASES.map((c) => [c.name, c] as const))(
    "%s: draws each edge of the flow graph once, and no other",
    (_n, c) => {
      const flowOf = ({ from, to, label, back }: FlowEdge) => ({ from, to, label, back });
      const order = (a: FlowEdge, b: FlowEdge) => a.from - b.from || a.to - b.to;
      const drawn = lay(c, measure).edges.map(flowOf).toSorted(order);
      expect(drawn).toEqual(toFlowGraph(c.program, c.routine).edges.map(flowOf).toSorted(order));
    },
  );

  it.each(CASES.map((c) => [c.name, c] as const))(
    "%s: every node is reached from Start",
    (_n, c) => {
      const chart = lay(c, measure);
      const reached = new Set([chart.nodes[0]?.id]);
      for (let grew = true; grew;) {
        grew = false;
        for (const edge of chart.edges) {
          if (reached.has(edge.from) && !reached.has(edge.to)) {
            reached.add(edge.to);
            grew = true;
          }
        }
      }
      const dead = new Set(["returns in a loop in an if"]); // the statements after a loop that always returns
      if (!dead.has(c.name))
        expect(chart.nodes.filter((node) => !reached.has(node.id))).toEqual([]);
    },
  );

  it.each(CASES.map((c) => [c.name, c] as const))(
    "%s: branches and loops take their shapes",
    (_n, c) => {
      const chart = lay(c, measure);
      const nodes = byId(chart);
      const labeledEdges = (id: ChartNodeId, label: "yes" | "no") =>
        chart.edges.filter((edge) => edge.from === id && edge.label === label);
      // A region's first chart node: a loop's diamond or check, past the top that its edge enters.
      const toFirst = (id: ChartNodeId) => {
        const to = nodes.get(id);
        const onward = chart.edges.find((edge) => edge.from === id);
        return to?.part === "top" && onward ? nodes.get(onward.to) : to;
      };
      for (const stmt of allStmts(caseBody(c))) {
        const form = getBlockDef(registryKey(stmt)).flow;
        if (!form || "jump" in form) {
          expect(getChartNode(chart, stmt.id, "stmt").shape).toBe("box");
          continue;
        }
        const inside = bodyRegions(stmt).flatMap((region) => [...allStmts(region.stmts)]);
        const under = chart.nodes.filter(
          (node) => node.block !== null && inside.some((s) => s.id === node.block),
        );
        if ("branch" in form) {
          const d = getChartNode(chart, stmt.id, "cond");
          const [yes] = labeledEdges(d.id, "yes");
          const [no] = labeledEdges(d.id, "no");
          if (!yes || !no) throw new Error(`branch ${stmt.id}`);
          expect(d.shape).toBe("diamond");
          // Yes leads straight down from the bottom corner, and No leaves the right corner and
          // turns down past the condition and its marks' column.
          const middle = d.y + d.h / 2;
          expect(yes.points[0]).toEqual({ x: center(d), y: d.y + d.h });
          expect(yes.points[1]?.x).toBe(center(d));
          const xNo = no.points[1]?.x ?? 0;
          expect(no.points.slice(0, 2)).toEqual([
            { x: d.x + d.w, y: middle },
            { x: xNo, y: middle },
          ]);
          const text = findTextBox(d);
          if (text) expect(xNo).toBeGreaterThanOrEqual(text.x + text.w + 16 - 1e-9);
          expect(no.points[2]?.x).toBe(xNo);
          // The No connector stands on the row of the Yes connector, 20 px below the diamond.
          expect(yes.anchor).toEqual({ x: center(d), y: d.y + d.h + 20 });
          expect(no.anchor).toEqual({ x: xNo, y: d.y + d.h + 20 });
          // Both regions start on one row, at least 48 px below the diamond (`chart.md`,
          // Verification).
          const starts = [yes, no].flatMap((edge) => {
            const to = toFirst(edge.to);
            return to && to.part !== "merge" ? [to] : [];
          });
          for (const to of starts) {
            expect(to.y - (d.y + d.h), String(to.id)).toBe(48 + Math.max(...starts.map(rise)));
          }
          if (starts.length === 2) expect(starts[0]?.y).toBe(starts[1]?.y);
          const yesStart = nodes.get(yes.to);
          if (yesStart?.part !== "merge") expect(yesStart && center(yesStart)).toBe(center(d));
          const noStart = nodes.get(no.to);
          if (noStart?.part !== "merge") expect(noStart && center(noStart)).toBe(xNo);
          const merge = chart.nodes.find((node) => node.block === stmt.id && node.part === "merge");
          if (merge) {
            expect(center(merge)).toBe(center(d));
            for (const node of under) expect(node.y + node.h).toBeLessThan(merge.y);
            const lowest = Math.max(d.y + d.h, ...under.map((node) => node.y + node.h));
            expect(merge.y).toBeGreaterThanOrEqual(lowest + 48);
            if (yes.to === merge.id) {
              expect(yes.points).toEqual([
                { x: center(d), y: d.y + d.h },
                { x: center(d), y: merge.y },
              ]);
            }
            if (no.to === merge.id) {
              expect(no.points.slice(2)).toEqual([
                { x: xNo, y: merge.y },
                { x: center(d), y: merge.y },
              ]);
            }
          }
          continue;
        }
        const overValues = "each" in form;
        const d = getChartNode(chart, stmt.id, overValues ? "check" : "cond");
        const top = getChartNode(chart, stmt.id, "top");
        expect(d.shape).toBe("diamond");
        const [yes] = labeledEdges(d.id, "yes");
        const [no] = labeledEdges(d.id, "no");
        if (!yes || !no) throw new Error(`loop ${stmt.id} edges`);
        expect(yes.points[0]).toEqual({ x: center(d), y: d.y + d.h }); // Yes leads down into the body
        expect(no.points[0]).toEqual({ x: d.x + d.w, y: d.y + d.h / 2 }); // No leaves to the right
        const bottom = Math.max(d.y + d.h, ...under.map((node) => node.y + node.h));
        expect(Math.max(...no.points.map((point) => point.y))).toBeGreaterThan(bottom);
        // The top is where the back edges join, 14 px above the diamond on the edge that
        // enters the loop, and its edge leads on to the diamond.
        expect(center(top)).toBe(center(d));
        expect(top.y).toBe(d.y - 14);
        expect(chart.edges.filter((edge) => edge.from === top.id)).toMatchObject([
          { to: d.id, points: [entryOf(top), entryOf(d)], arrow: true },
        ]);
        const backs = backEdges(chart, top);
        expect(backs.every((edge) => edge.back)).toBe(true);
        for (const back of backs) {
          const lane = Math.min(...back.points.map((point) => point.x));
          for (const node of [d, ...under]) expect(lane).toBeLessThan(node.x);
          expect(back.points.at(-1)).toEqual({ x: center(d), y: top.y });
        }
        if (overValues) {
          const take = getChartNode(chart, stmt.id, "take");
          // The take stands 24 px below the check, on the edge that Yes labels.
          expect(take.y - (d.y + d.h)).toBe(24);
          expect(center(take)).toBe(center(d));
          expect(yes.to).toBe(take.id);
          for (const node of under) expect(node.y).toBeGreaterThan(take.y + take.h);
        }
      }
    },
  );

  it.each(CASES.map((c) => [c.name, c] as const))(
    "%s: every diamond is 48 × 34 px, its text on its right above its No edge",
    (_n, c) => {
      for (const node of lay(c, measure).nodes.filter((n) => n.shape === "diamond")) {
        expect([node.w, node.h]).toEqual([48, 34]);
        const text = findTextBox(node);
        if (!text) continue;
        // 12 px from the right corner, the last line's middle 16 px above the middle.
        expect(text.x - (node.x + node.w)).toBe(12);
        expect(text.y + text.h - LINE / 2).toBe(node.y + node.h / 2 - 16);
        expect(rightOfAxis(node)).toBeCloseTo(text.x + text.w - center(node));
      }
    },
  );

  it.each(CASES.map((c) => [c.name, c] as const))(
    "%s: an edge with a connector is 48 px and one without is 24 px",
    (_n, c) => {
      const chart = lay(c, measure);
      const nodes = byId(chart);
      for (const edge of chart.edges) {
        const from = nodes.get(edge.from);
        // An edge into a loop's top from above goes on through the top into the diamond.
        const into = nodes.get(edge.to);
        const onward = chart.edges.find((other) => other.from === edge.to);
        const to = into?.part === "top" && !edge.back && onward ? nodes.get(onward.to) : into;
        const [a, b] = edge.points;
        // A straight edge from one chart node down to another.
        if (!from || !to || !a || !b || edge.points.length !== 2 || a.x !== b.x) continue;
        if (to.shape === "junction" || from.shape === "junction") continue;
        // The edge into a diamond grows with its text's lines, and a branch's Yes edge with the
        // first line of its No region too.
        const length = to.y - (from.y + from.h);
        const expected = (edge.place ? 48 : 24) + rise(to);
        if (edge.label) expect(length, edge.id).toBeGreaterThanOrEqual(expected);
        else expect(length, edge.id).toBe(expected);
      }
    },
  );

  it.each(CASES.map((c) => [c.name, c] as const))(
    "%s: a connector stands on 48 px of straight line, the arrowhead left out",
    (_n, c) => {
      const chart = lay(c, measure);
      const nodes = byId(chart);
      // A branch's connectors stand on one row, which the shapes test checks.
      const branches = new Set(
        [...allStmts(caseBody(c))]
          .filter((stmt) => "branch" in (getBlockDef(registryKey(stmt)).flow ?? {}))
          .map((stmt) => getChartNode(chart, stmt.id, "cond").id),
      );
      for (const edge of chart.edges) {
        if (!edge.place || (edge.label && branches.has(edge.from))) continue;
        const all = segments(edge);
        const index = all.findIndex(([a, b]) => crosses(edge.anchor, edge.anchor, toBox(a, b)));
        const [a, b] = all[index] ?? [];
        if (!a || !b) throw new Error(`no segment holds the connector of ${edge.id}`);
        // An edge into a loop's top from above goes on 14 px through the top into the diamond.
        const last = index === all.length - 1;
        const onward = last && nodes.get(edge.to)?.part === "top" && !edge.back;
        const length = Math.abs(b.x - a.x) + Math.abs(b.y - a.y) + (onward ? 14 : 0);
        expect(length, edge.id).toBeGreaterThanOrEqual(48);
        const head = (edge.arrow || onward) && last ? ARROW : 0;
        const along = Math.abs(edge.anchor.x - a.x) + Math.abs(edge.anchor.y - a.y);
        expect(along, edge.id).toBe((48 - head) / 2);
      }
    },
  );

  it.each(CASES.map((c) => [c.name, c] as const))(
    "%s: each region offers the places 0..n once",
    (_n, c) => {
      const chart = lay(c, measure);
      const count = new Map<string, number>();
      for (const edge of chart.edges) {
        if (!edge.place) continue;
        const key = `${edge.place.parent}/${edge.place.slot}/${edge.place.index}`;
        count.set(key, (count.get(key) ?? 0) + 1);
      }
      const expectRegion = (parent: string, slot: string, stmts: Stmt[]) => {
        for (let index = 0; index <= stmts.length; index += 1) {
          // A Return's edge to End carries the place after it; after a branch whose regions all
          // return nothing flows on, so no edge is there to carry one.
          const before = stmts[index - 1];
          const offered = before === undefined || flows(before) || leaves(before);
          expect(count.get(`${parent}/${slot}/${index}`), `${parent}/${slot}/${index}`).toBe(
            offered ? 1 : undefined,
          );
        }
      };
      expectRegion(c.routine, c.routine === "main" ? "main" : "body", caseBody(c));
      for (const stmt of allStmts(caseBody(c))) {
        for (const region of bodyRegions(stmt)) expectRegion(stmt.id, region.slot, region.stmts);
      }
    },
  );

  it.each(CASES.map((c) => [c.name, c] as const))("%s: deterministic", (_n, c) => {
    expect(lay(c, measure)).toEqual(lay({ ...c, program: structuredClone(c.program) }, measure));
  });
});

function isOnBorder(point: { x: number; y: number }, node: PlacedNode): boolean {
  if (node.w === 0) return point.x === node.x && point.y === node.y;
  const onX = point.x === node.x || point.x === node.x + node.w;
  const onY = point.y === node.y || point.y === node.y + node.h;
  const inX = point.x >= node.x && point.x <= node.x + node.w;
  const inY = point.y >= node.y && point.y <= node.y + node.h;
  return (onX && inY) || (onY && inX);
}

describe("layout of jumps", () => {
  const edgesFrom = (chart: ChartLayout, id: ChartNodeId) =>
    chart.edges.filter((edge) => edge.from === id);
  const opts = { routine: "main", inputs: {}, measure: estimatedWidth } as const;

  it("in a for loop, break leads past the loop and continue up the back lane to its top", () => {
    const stop = brk();
    const skip = cont();
    const loop = each("i", range(num(9)), [if_(createLessThan("i", 2), [skip], [stop])]);
    const after = print(str("after"));
    const chart = getLayout(program([loop, after]), opts);
    const node = (block: string, part: ChartNode["part"]) => getChartNode(chart, block, part);
    const exit = node(loop.id, "exit");
    const top = node(loop.id, "top");
    expect(edgesFrom(chart, node(stop.id, "stmt").id).map((edge) => edge.to)).toEqual([exit.id]);
    expect(edgesFrom(chart, node(skip.id, "stmt").id)).toMatchObject([
      { to: top.id, back: true, arrow: true },
    ]);
    const no = edgesFrom(chart, node(loop.id, "check").id).find((edge) => edge.label === "no");
    expect(no?.to).toBe(exit.id);
    expect(edgesFrom(chart, exit.id)).toMatchObject([
      { to: node(after.id, "stmt").id, place: { parent: "main", slot: "main", index: 1 } },
    ]);
  });

  it("in a while, continue joins the back lane where the back edges turn, and break leads past the loop", () => {
    const stop = brk();
    const skip = cont();
    const loop = while_(createLessThan("i", 9), [if_(createLessThan("i", 2), [skip]), stop]);
    const chart = getLayout(program([assign("i", num(0)), loop]), opts);
    const top = getChartNode(chart, loop.id, "top");
    const [jump] = edgesFrom(chart, getChartNode(chart, skip.id, "stmt").id);
    expect(edgesFrom(chart, getChartNode(chart, stop.id, "stmt").id)).toMatchObject([
      {
        to: getChartNode(chart, loop.id, "exit").id,
        place: { parent: loop.id, slot: "body", index: 2 },
      },
    ]);
    // The body ends in a jump, so the continue's is the one back edge.
    const backs = backEdges(chart, top);
    expect(backs).toEqual([jump]);
    // Its last three points are the back lane's: across, up, and into the top.
    const lane = jump?.points.slice(-3) ?? [];
    expect(lane[0]?.y).toBe(jump?.points.at(-4)?.y);
    expect(lane.at(-1)).toEqual(entryOf(top));
  });

  it("a jump outside every loop is an ordinary box with an edge to the next chart node", () => {
    const stop = brk();
    const after = print(num(1));
    const chart = getLayout(program([stop, after]), opts);
    expect(
      edgesFrom(chart, getChartNode(chart, stop.id, "stmt").id).map((edge) => edge.to),
    ).toEqual([getChartNode(chart, after.id, "stmt").id]);
  });
});

describe("layout of connectors and lanes", () => {
  it("a `while`'s back edge carries the connector after a body that ends in a loop, below that loop", () => {
    const inner = while_(createLessThan("x", 2), [assign("x", bin("+", v("x"), num(1)))]);
    const outer = while_(createLessThan("x", 9), [inner]);
    const chart = getLayout(program([assign("x", num(0)), outer]), {
      routine: "main",
      inputs: {},
      measure: estimatedWidth,
    });
    const [back] = backEdges(chart, getChartNode(chart, outer.id, "top"));
    const check = getChartNode(chart, inner.id, "cond");
    if (!back) throw new Error("no back edge");
    expect(back.place).toEqual({ parent: outer.id, slot: "body", index: 1 });
    // On the axis below the inner loop, not on the inner loop's No lane.
    expect(back.anchor.x).toBe(center(check));
    const lowest = Math.max(...back.points.slice(0, -4).map((point) => point.y));
    expect(back.anchor.y).toBe(lowest + 24);
  });

  it("the edge into a loop carries its connector as on an edge into the diamond", () => {
    const first = assign("x", num(0));
    const loop = while_(createLessThan("x", 2), []);
    const chart = getLayout(program([first, loop]), {
      routine: "main",
      inputs: {},
      measure: estimatedWidth,
    });
    const top = getChartNode(chart, loop.id, "top");
    const into = chart.edges.find((edge) => edge.to === top.id && !edge.back);
    const from = getChartNode(chart, first.id, "stmt");
    // 20 px below the box, as on any 48 px edge that ends in an arrowhead.
    expect(into?.anchor).toEqual({ x: center(from), y: from.y + from.h + 20 });
  });

  it("a Return in the Yes region runs down a lane right of the axis, past the No region's edge", () => {
    const branch = if_(createLessThan("x", 0), [ret(num(1))], [print(str("a long message here"))]);
    const after = print(num(2));
    const f = createFunction("f", [branch, after]);
    const chart = getLayout(program([], { functions: [f] }), {
      routine: f.id,
      inputs: {},
      measure: estimatedWidth,
    });
    const d = getChartNode(chart, branch.id, "cond");
    const merge = getChartNode(chart, branch.id, "merge");
    const end = getChartNode(chart, null, "end");
    const last = getChartNode(chart, after.id, "stmt");
    const toEnd = chart.edges.find((edge) => edge.to === end.id && edge.from !== last.id);
    if (!toEnd) throw new Error("no return edge");
    // Below the merge, the Return's row starts right of the axis, so it doesn't cross the flow
    // that goes on from the merge.
    const below = toEnd.points.filter((point) => point.y > merge.y);
    expect(Math.min(...below.map((point) => point.x))).toBeGreaterThan(center(d));
  });

  it("keeps an edge's id when a statement is inserted before its chart nodes", () => {
    const loop = while_(createLessThan("x", 2), [print(v("x"))]);
    const opts = { routine: "main", inputs: {}, measure: estimatedWidth } as const;
    const ids = (stmts: Stmt[]) => {
      const chart = getLayout(program(stmts), opts);
      const top = getChartNode(chart, loop.id, "top");
      return chart.edges.filter((edge) => edge.from === top.id).map((edge) => edge.id);
    };
    expect(ids([assign("x", num(0)), print(num(1)), loop])).toEqual(
      ids([assign("x", num(0)), loop]),
    );
  });

  it("draws a dot on a junction that two or more edges reach", () => {
    const stop = brk();
    const loop = each("i", range(num(3)), [if_(createLessThan("i", 1), [stop])]);
    const plain = while_(createLessThan("x", 1), [brk()]);
    const chart = getLayout(program([assign("x", num(0)), loop, plain]), {
      routine: "main",
      inputs: {},
      measure: estimatedWidth,
    });
    const joins = toJoins(chart);
    const has = (block: string, part: ChartNode["part"]) =>
      joins.has(getChartNode(chart, block, part).id);
    // The back edge joins the loop's entry, and `No` and the break join below the loop.
    expect([has(loop.id, "top"), has(loop.id, "exit")]).toEqual([true, true]);
    // Only the empty `No` region reaches the merge, because the `Yes` region breaks.
    expect(joins.has(chart.nodes.find((node) => node.part === "merge")?.id ?? -1)).toBe(false);
    // A body that ends in a break returns to no top, so one edge reaches it.
    expect([has(plain.id, "top"), has(plain.id, "exit")]).toEqual([false, true]);
  });
});

describe("layout texts", () => {
  it("main: Start, one Input chart node per input with the chosen values, the statements, End", () => {
    const sum = CHALLENGES.find((challenge) => challenge.id === "sum-to-n");
    if (!sum) throw new Error("sum-to-n missing");
    const chart = getLayout(sum.solution, {
      routine: "main",
      inputs: { n: 0 },
      measure: estimatedWidth,
    });
    expect(chart.nodes.slice(0, 2).map((node) => node.text)).toEqual(["Start", "Input n ← 0"]);
    expect(
      getLayout(sum.solution, {
        routine: "main",
        inputs: caseInputs(sum.solution, 0),
        measure: estimatedWidth,
      }).nodes[1]?.text,
    ).toBe("Input n ← 10");
    expect(chart.nodes.at(-1)?.text).toBe("End");
    // Every statement in the notation, the first value of `total` as every later one.
    const drawn = chart.nodes.slice(2, -1).filter((node) => node.shape !== "junction");
    expect(drawn.map((node) => node.text)).toEqual([
      "total ← 0",
      "next in range(1, n + 1)",
      "i ← next",
      "total ← total + i",
    ]);
  });

  it("a diamond is its condition without ?; a function chart starts with its signature and has no inputs", () => {
    const found = ret(v("x"));
    const fallback = ret(num(0));
    const check = if_(bin("==", bin("%", v("x"), num(15)), num(0)), [found]);
    const f = createFunction("f", [check, fallback]);
    const chart = getLayout(
      program([], { functions: [f], inputs: [{ name: "n", kind: "number" }] }),
      {
        routine: f.id,
        inputs: {},
        measure: estimatedWidth,
      },
    );
    expect(chart.nodes[0]?.text).toBe("Start f(x)");
    expect(chart.nodes.some((node) => node.part === "input")).toBe(false);
    expect(getChartNode(chart, check.id, "cond").text).toBe("x % 15 == 0");
    const returnBoxes = new Set(
      [found, fallback].map((stmt) => getChartNode(chart, stmt.id, "stmt").id),
    );
    const returns = chart.edges.filter((edge) => returnBoxes.has(edge.from));
    const end = getChartNode(chart, null, "end").id;
    expect(returns.map((edge) => edge.to)).toEqual([end, end]); // a Return leads to End
  });

  it("gives a function chart's Start its function as block, and main's terminals none", () => {
    const f = createFunction("f", [ret(v("x"))]);
    const p = program([print(num(1))], { functions: [f] });
    const opts = { inputs: {}, measure: estimatedWidth };
    const blocks = (routine: Routine) =>
      getLayout(p, { routine, ...opts })
        .nodes.filter((node) => node.shape === "terminal")
        .map((node) => [node.part, node.block]);
    expect(blocks(f.id)).toEqual([
      ["start", f.id],
      ["end", null],
    ]);
    expect(blocks("main")).toEqual([
      ["start", null],
      ["end", null],
    ]);
  });

  it("a block with a caption shows it alone, with what it would draw otherwise as the title", () => {
    const captioned = { ...print(v("x")), caption: "Show x" };
    const unfinished = { ...print(ast.empty()), caption: "Show y" };
    const loop = { ...each("i", range(num(3)), []), caption: "Three times" };
    const check = { ...if_(bin("<", v("x"), num(2)), []), caption: "Small?" };
    const chart = getLayout(program([assign("x", num(1)), captioned, unfinished, loop, check]), {
      routine: "main",
      inputs: {},
      measure: estimatedWidth,
    });
    const node = (id: string, part: ChartNode["part"] = "stmt") => getChartNode(chart, id, part);
    expect(node(captioned.id)).toMatchObject({ text: "Show x", title: "print(x)" });
    expect(node(unfinished.id)).toMatchObject({ text: "print(values)" });
    expect(node(unfinished.id).title).toBeUndefined();
    expect(node(loop.id, "check")).toMatchObject({
      text: "Three times",
      title: "next in range(3)",
    });
    expect(node(loop.id, "take").text).toBe("i ← next");
    const drafted = { ...each("k", ast.empty(), []), caption: "Counting" };
    const unfinishedLoop = getLayout(program([drafted]), {
      routine: "main",
      inputs: {},
      measure: estimatedWidth,
    });
    expect(getChartNode(unfinishedLoop, drafted.id, "check").text).toBe("next in values");
    expect(node(check.id, "cond")).toMatchObject({ text: "Small?", title: "x < 2" });
  });

  it("a condition with and and or takes one line per operand, the lines starting together", () => {
    const measure: Measure = (span) => span.text.length * 7;
    const createDivisibleCheck = (by: number) => bin("==", bin("%", v("year"), num(by)), num(0));
    const leap = if_(
      bin(
        "or",
        bin("and", createDivisibleCheck(4), bin("!=", bin("%", v("year"), num(100)), num(0))),
        createDivisibleCheck(400),
      ),
      [],
    );
    const short = if_(bin("and", createDivisibleCheck(15), bin("<", v("year"), ast.empty())), []);
    const chart = getLayout(program([assign("year", num(1900)), leap, short]), {
      routine: "main",
      inputs: {},
      measure,
    });
    const node = (id: string) => getChartNode(chart, id, "cond");
    const lines = (id: string) => {
      const spans = node(id).spans;
      const dys = [...new Set(spans.map((span) => span.dy))];
      return dys.map((dy) => {
        const line = spans.filter((span) => span.dy === dy);
        return { dx: line[0]?.dx, text: joinSpans(line).trimEnd() };
      });
    };
    expect(node(leap.id).text).toBe("year % 4 == 0 and year % 100 != 0 or year % 400 == 0");
    expect(lines(leap.id).map((line) => line.text)).toEqual([
      "year % 4 == 0",
      "and year % 100 != 0",
      "or year % 400 == 0",
    ]);
    expect(new Set(lines(leap.id).map((line) => line.dx)).size).toBe(1);
    expect(new Set(node(leap.id).spans.map((span) => span.dy))).toEqual(
      new Set([-16 - 2 * LINE, -16 - LINE, -16]),
    );
    expect(lines(short.id).map((line) => line.text)).toEqual([
      "year % 15 == 0",
      "and year < value",
    ]);
  });

  it("a variable's span is measured bold", () => {
    const measure: Measure = (span) => span.text.length * (span.variable ? 10 : 5);
    const shown = print(v("abc"));
    const chart = getLayout(program([shown]), { routine: "main", inputs: {}, measure });
    const { spans } = getChartNode(chart, shown.id, "stmt");
    expect(spans.map((span) => [span.text, span.w, span.variable])).toEqual([
      ["print(", 30, undefined],
      ["abc", 30, true],
      [")", 5, undefined],
    ]);
  });

  it("every chart node's text is the chart's own or the learner's, none from a catalog (chart.md, Shapes)", () => {
    const named = { ...print(v("n")), caption: "Show it" };
    const chart = getLayout(program([named, if_(bin("<", v("n"), num(3)), [])]), {
      routine: "main",
      inputs: {},
      measure: estimatedWidth,
    });
    expect(chart.nodes.filter((node) => node.text !== "").map((node) => node.text)).toEqual([
      CHART_TEXT.start,
      "Show it",
      "n < 3",
      CHART_TEXT.end,
    ]);
  });

  it("an empty main offers its one connector between Start and End", () => {
    const chart = getLayout(program([]), { routine: "main", inputs: {}, measure: estimatedWidth });
    expect(chart.edges).toHaveLength(1);
    expect(chart.edges[0]).toMatchObject({
      from: 0,
      to: 1,
      place: { parent: "main", slot: "main", index: 0 },
    });
  });
});
