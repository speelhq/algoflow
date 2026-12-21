// The chart's layout, computed and never placed by hand. Every statement
// becomes a fragment around a vertical axis with a left and a right extent; a region stacks
// its fragments on one axis, a branch leads Yes straight down from its diamond and No from its
// right corner to a column on the right, both regions starting on one row, and a loop keeps a
// lane on its left for the back edge and one on its right for the No edge. A fragment's lanes
// lie inside its own extents, so nested lanes never collide. A diamond's condition stands on its
// right, above its No edge, inside the fragment's right extent.
// A `Return` and a jump leave by the right: a `Return` for `End`, a jump for its loop, whose
// `next` lane and `No` lane take it to the next pass or past the loop.
// Places the chart nodes of the routine's flow graph region by region, and draws each edge of the
// graph. Reads `def.flow` for a region's slot, never a type.
import { inputValue } from "@/lang/data";
import { findJump, type Jump } from "@/lang/flow";
import { blocksById } from "@/lang/scope";
import type {
  Block,
  ChartNode,
  ChartNodeId,
  Data,
  FlowEdge,
  FlowGraph,
  FlowPart,
  FlowRegion,
  Name,
  NodeId,
  Place,
  Program,
  RegionParent,
  Routine,
  Stmt,
} from "@/lang/types";
import { getBlockDef, registryKey } from "@/blocks/registry";
import {
  CHART_TEXT,
  holdsDraft,
  loopPartSpans,
  inputSpans,
  joinSpans,
  conditionLines,
  notationSpans,
  type NotationSpan,
  SEPARATOR,
  filledSpans,
} from "./text";

export type Point = { x: number; y: number };
export type Shape = ChartNode["shape"];
/** A chart node of the flow graph, placed with its text (`chart.md`, Shapes). */
export type PlacedNode = ChartNode & {
  text: string;
  /** What the chart node draws without its caption, shown on hover where it shows its caption instead. */
  title?: string;
  /**
   * The text in spans, each at `dx` from the chart node's left with width `w`; a slot's span names
   * it.
   */
  spans: PlacedSpan[];
  /** Top-left corner; a junction is a point (`w = h = 0`). */
  x: number;
  y: number;
  w: number;
  h: number;
};
/** An edge of the flow graph, drawn. */
export type ChartEdge = FlowEdge & {
  /** `<from>><to>` by their keys (`toNodeKey()`), with `:<label>` when labeled. */
  id: string;
  /** An orthogonal polyline from the border of `from` to the border of `to`. */
  points: Point[];
  /** Where a block inserted on this edge goes; null where none can. */
  place: Place | null;
  /**
   * Where the `+` connector sits: on the straight part of one segment of the edge, the arrowhead
   * left out (`chart.md`, Editing on the chart, Connectors).
   */
  anchor: Point;
  /** Where a labeled edge's `Yes` or `No` stands (`chart.md`, Shapes, Edges). */
  labelAt?: LabelAt;
  /** The edge ends in an arrowhead (`chart.md`, Shapes, Edges). */
  arrow: boolean;
};
/**
 * A `Yes` or `No`: starting at the point, beside a connector, or centered on it, on the free part
 * of a loop's `No` edge. The point is the label's middle in height.
 */
export type LabelAt = Point & { align: "start" | "middle" };
/**
 * A span at `dx` from the chart node's left with width `w`, its middle `dy` from the chart node's
 * middle; a diamond's spans stand right of the diamond, above its middle.
 */
export type PlacedSpan = NotationSpan & { dx: number; dy: number; w: number };
export type ChartLayout = {
  nodes: PlacedNode[];
  edges: ChartEdge[];
  width: number;
  height: number;
};
/** The width of a span's text in px, in the typeface and weight the chart draws it in. */
export type Measure = (span: NotationSpan) => number;
export type LayoutOptions = {
  /** The values the Input chart nodes show: the chosen case's. */
  inputs: Readonly<Record<Name, Data>>;
  measure: Measure;
};

/** An edge with a connector: 12 px of line, the 24 px connector, and 12 px of line. */
const GAP_Y = 48;
/** An edge without a connector. */
const EDGE = 24;
/** Between a branch's two regions. */
const GAP_X = 40;
const LANE = 24;
/** A loop's top junction above its diamond, below the connector of the edge that enters it. */
const TOP_DROP = 10;
/** How far a loop's top stands above its diamond. */
const TOP_RISE = EDGE - TOP_DROP;
/** A back edge's turn below a loop's body, and the loop's `No` row below that turn. */
const TURN = 16;
/** The length of an arrowhead, which the chart draws to match. */
export const ARROW = 8;
/** The diameter of a `+` connector. */
const CONNECTOR = 24;
/** How far a `Yes` or `No` stands right of an edge that leads down, clear of its connector. */
const LABEL_OFFSET = 18;
/** Room right of an edge that leads down for its `Yes` or `No`. */
const LABEL = LABEL_OFFSET + 26;
/** A diamond's condition starts this far right of its right corner. */
const TEXT_GAP = 12;
/**
 * The middle of a condition's last line above the `No` edge: its baseline 12 px above the edge,
 * and half the height of a lowercase letter of the chart's 13 px text.
 */
const CONDITION_RISE = 16;
/**
 * The marks' column right of a condition: 16 px from its longest line, 16 px wide, and 16 px
 * before a `No` edge that turns down past it.
 */
const MARKS = { gap: 16, width: 16, margin: 16 } as const;
const DIAMOND_WIDTH = 48;
const HEIGHT: Record<Shape, number> = {
  terminal: 36,
  input: 40,
  box: 40,
  diamond: 34,
  junction: 0,
};

/** A width estimated from the length of the text, where no font can measure it. */
export const estimatedWidth: Measure = (span) => span.text.length * 7.2;
/** The pitch of a condition's lines. */
export const LINE = 20;

/**
 * The box a chart node takes with its text: a diamond's condition and the marks' column stand on
 * its right, and its lines reach above it.
 */
export function toRowBox(node: PlacedNode): { x: number; y: number; w: number; h: number } {
  // The space that ends a line takes no room (`conditionLines()`).
  const drawn = node.spans.filter((span) => span.text.trim() !== "");
  if (node.shape !== "diamond" || drawn.length === 0) {
    return { x: node.x, y: node.y, w: node.w, h: node.h };
  }
  const middle = node.y + node.h / 2;
  const right = Math.max(...drawn.map((span) => span.dx + span.w));
  const top = Math.min(node.y, ...node.spans.map((span) => middle + span.dy - LINE / 2));
  return {
    x: node.x,
    y: top,
    w: right + MARKS.gap + MARKS.width,
    h: node.y + node.h - top,
  };
}

/** How far a chart node, with its condition and marks' column, reaches right of its axis. */
export function rightOfAxis(node: PlacedNode): number {
  const box = toRowBox(node);
  return box.x + box.w - (node.x + node.w / 2);
}

/**
 * The middle of the marks' column on the row of a diamond's condition's line whose spans stand
 * `dy` from the diamond's middle.
 */
export function toMarkCenter(node: PlacedNode, dy: number): Point {
  const box = toRowBox(node);
  return { x: box.x + box.w - MARKS.width / 2, y: node.y + node.h / 2 + dy };
}

/**
 * How much longer the edge into a chart node is: one line's pitch for each line of a condition
 * past the first, so that its first line stays clear of the chart node above.
 */
function getRise(node: PlacedNode): number {
  const lines = new Set(node.spans.map((span) => span.dy)).size;
  return node.shape === "diamond" ? LINE * Math.max(0, lines - 1) : 0;
}

/** Where a flow that leaves its region goes: `End`, past its loop, or into the loop's next pass. */
type Leave = Jump;
/** A flow that still needs its target: the points so far, and the place its edge will carry. */
type Stub = {
  from: ChartNodeId;
  label?: "yes" | "no";
  points: Point[];
  place: Place | null;
  /** For a flow leaving its region, where it goes. */
  to?: Leave;
};
type Frag = {
  left: number;
  right: number;
  height: number;
  /** How much longer the edge into the fragment is (`getRise()`). */
  above: number;
  nodes: PlacedNode[];
  edges: ChartEdge[];
  /**
   * The chart node an incoming edge ends on, at the fragment's (0, 0) or, for a loop's top, above
   * it; null for an empty region.
   */
  entry: ChartNodeId | null;
  /** Falls through to whatever follows; null when nothing does (a `Return`). */
  out: Stub | null;
  /** Flows that leave the region (for `End`, or for a loop), each ending on its right boundary. */
  escapes: Stub[];
};
/** The slot of a region: `main`, or a compound statement's body slot. */
type RegionSlot = Place["slot"];

function emptyFrag(): Frag {
  return {
    left: 0,
    right: 0,
    height: 0,
    above: 0,
    nodes: [],
    edges: [],
    entry: null,
    out: null,
    escapes: [],
  };
}

const lastPoint = (points: Point[]): Point => points[points.length - 1] ?? { x: 0, y: 0 };

/** The chart node an incoming edge of a fragment ends on. */
function getEntryNode(frag: Frag): PlacedNode {
  const found = frag.nodes.find((node) => node.id === frag.entry);
  if (!found) throw new Error(`no entry chart node ${String(frag.entry)}`);
  return found;
}

function shiftPoints(points: Point[], dx: number, dy: number): void {
  for (const point of points) {
    point.x += dx;
    point.y += dy;
  }
}

function shift(frag: Frag, dx: number, dy: number): Frag {
  for (const node of frag.nodes) {
    node.x += dx;
    node.y += dy;
  }
  for (const line of frag.edges) {
    shiftPoints(line.points, dx, dy);
    shiftPoints([line.anchor, ...(line.labelAt ? [line.labelAt] : [])], dx, dy);
  }
  for (const stub of [...(frag.out ? [frag.out] : []), ...frag.escapes]) {
    shiftPoints(stub.points, dx, dy);
  }
  return frag;
}

/**
 * Where the `+` connector of an edge sits (`chart.md`, Editing on the chart, Connectors), on the
 * straight part of one segment, the arrowhead left out:
 * - `last`: its last vertical segment
 * - `turn`: for a back edge, the segment that reaches its turn, the first point the back edge adds
 * - `through`: for an edge into a loop's top from above, its last segment as if it went on through
 *   the top into the diamond with an arrowhead, because the line goes on there
 * - a point that the route sets, such as a branch's connectors on one row
 */
type ConnectorAt = "last" | "turn" | "through" | Point;

/**
 * How an edge ends and where its marks stand, which every drawing of an edge states: its connector,
 * its `Yes` or `No` beside the connector or at a point that the route sets, and whether it ends in
 * an arrowhead (`chart.md`, Shapes, Edges).
 */
type EdgeEnds = { connector: ConnectorAt; label: "connector" | LabelAt; arrow: boolean };

/** The ends of an edge into a chart node: its connector on its last vertical segment. */
const INTO_CHART_NODE: EdgeEnds = { connector: "last", label: "connector", arrow: true };

/** The ends of an edge into a junction that it goes on through, such as a merge or a loop's exit. */
const INTO_JUNCTION: EdgeEnds = { connector: "last", label: "connector", arrow: false };

/**
 * Whether an edge from above into `entry`, the first chart node of a fragment, ends in an
 * arrowhead: into a chart node it does, and into a loop's top it doesn't, because it goes on
 * through the top.
 */
const endsInArrowhead = (entry: PlacedNode): boolean => entry.part !== "top";

/**
 * The ends of an edge from above into `entry`, the first chart node of a fragment, with the
 * connector on its last segment, or into a loop's top where an edge on to the diamond would
 * carry it.
 */
function intoEntry(entry: PlacedNode): EdgeEnds {
  return endsInArrowhead(entry)
    ? INTO_CHART_NODE
    : { connector: "through", label: "connector", arrow: false };
}

/**
 * Where the connector of an edge sits, on the segment that ends at point `end`: centered on the
 * segment's first 48 px, the arrowhead left out when the segment ends the edge in one.
 */
function anchorPoint(points: Point[], end: number, arrow: boolean): Point {
  const a = points[end - 1] ?? { x: 0, y: 0 };
  const b = points[end] ?? a;
  const length = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
  const head = arrow && end === points.length - 1 ? ARROW : 0;
  const along = Math.max(0, Math.min(GAP_Y, length) - head) / 2;
  const toward = (from: number, to: number) => from + Math.sign(to - from) * along;
  return { x: toward(a.x, b.x), y: toward(a.y, b.y) };
}

/**
 * The chart node that stands for a block: a loop over values' check, else a statement's box or
 * diamond, or a function's `Start`; undefined for a block that no chart node of `nodes` draws.
 */
export function findBlockNode(nodes: readonly PlacedNode[], block: NodeId): PlacedNode | undefined {
  const own = nodes.filter((node) => node.block === block);
  return (
    own.find((node) => node.part === "check") ??
    own.find((node) => node.part === "stmt" || node.part === "cond" || node.part === "start")
  );
}

/**
 * A chart node's key, the same in every layout while its block stays: its block and part, its
 * part alone for `main`'s `Start` and `End`, or its place for an Input chart node. An edge's id and
 * React key on it, because a chart node's id is its place in the graph, which an edit before it
 * changes, and an element keyed on it would then stand for another chart node.
 */
export function toNodeKey(node: ChartNode): string {
  if (node.block !== null) return `${node.block}:${node.part}`;
  return node.part === "input" ? `input:${node.id}` : node.part;
}

/** Where an edge into `node` from above ends: the middle of its top, or the junction itself. */
const entryPoint = (node: PlacedNode): Point => ({ x: node.x + node.w / 2, y: node.y });

/** The drawing of the graph's edge `flow` from `stub` along `rest` to `to`, with its `ends`. */
function drawEdge(
  flow: FlowEdge,
  from: ChartNode,
  stub: Stub,
  to: PlacedNode,
  rest: Point[],
  ends: EdgeEnds,
): ChartEdge {
  const points: Point[] = [];
  let turn = 1;
  for (const [index, point] of [...stub.points, ...rest].entries()) {
    const before = points[points.length - 1];
    if (!before || before.x !== point.x || before.y !== point.y) points.push({ ...point });
    if (index === stub.points.length) turn = Math.max(1, points.length - 1);
  }
  let lastVertical = 1;
  for (let i = 1; i < points.length; i += 1) {
    if (points[i - 1]?.x === points[i]?.x) lastVertical = i;
  }
  const { connector, label, arrow } = ends;
  const last = lastPoint(points);
  const anchor =
    typeof connector === "object"
      ? { ...connector }
      : connector === "through"
        ? anchorPoint(
            [...points.slice(0, -1), { x: last.x, y: last.y + TOP_RISE }],
            lastVertical,
            true,
          )
        : anchorPoint(points, connector === "turn" ? turn : lastVertical, arrow);
  const made: ChartEdge = {
    ...flow,
    id: `${toNodeKey(from)}>${toNodeKey(to)}${flow.label ? `:${flow.label}` : ""}`,
    points,
    place: stub.place,
    anchor,
    arrow,
  };
  if (stub.label) {
    made.labelAt =
      label === "connector"
        ? { x: anchor.x + LABEL_OFFSET, y: anchor.y, align: "start" }
        : { ...label };
  }
  return made;
}

/** A loop's body as placed below its check: its region, what falls out of it, and its `y`. */
type LoopBody = { region: Frag; out: Stub | null; y: number };
/**
 * The flows leaving a loop's body, by where they go: its own `exit` and `next` jumps, and the
 * flows of its `Return`s, which pass on to `End`.
 */
type BodyEscapes = { exitJumps: Stub[]; nextJumps: Stub[]; returns: Stub[] };
/**
 * Where a loop's lanes run: the back edge on the left, then on the right the `next` lane and
 * the `No` lane outside it; the row where the back edge turns, and the row below the loop.
 */
type LoopLanes = { xBack: number; xNext: number; xNo: number; yTurn: number; yBelow: number };

/** Groups the flows leaving a loop's body by where they go. */
function groupEscapes(body: LoopBody): BodyEscapes {
  const { escapes } = body.region;
  return {
    exitJumps: escapes.filter((escape) => escape.to === "exit"),
    nextJumps: escapes.filter((escape) => escape.to === "next"),
    returns: escapes.filter((escape) => escape.to !== "exit" && escape.to !== "next"),
  };
}

/** The lanes around a loop's check, its take, its placed body, and the flows leaving its body. */
function loopLanes(
  check: PlacedNode,
  take: PlacedNode | null,
  body: LoopBody,
  bodyEscapes: BodyEscapes,
): LoopLanes {
  const above = take ?? check;
  const bottom = body.region.entry === null ? above.y + above.h : body.y + body.region.height;
  // The back edge carries the connector after the body when the body flows out.
  const yTurn = bottom + (body.out === null ? TURN : GAP_Y);
  const half = Math.max(check.w / 2, take ? take.w / 2 : 0);
  const xNext = Math.max(half, body.region.right) + LANE;
  // A `next` lane runs down inside the `No` lane when the body has a jump to the next pass.
  const xLane = bodyEscapes.nextJumps.length > 0 ? xNext + LANE : xNext;
  return {
    xBack: -(Math.max(half, body.region.left) + LANE),
    xNext,
    // The `No` edge leaves room for its label past the condition and its marks' column.
    xNo: Math.max(xLane, rightOfAxis(check) + LABEL),
    yTurn,
    yBelow: yTurn + TURN,
  };
}

/** The way from the row where a loop's back edges turn up the left lane to the loop's top. */
function backLane(top: PlacedNode, lanes: LoopLanes): Point[] {
  const { xBack, yTurn } = lanes;
  return [
    { x: xBack, y: yTurn },
    { x: xBack, y: top.y },
    { x: 0, y: top.y },
  ];
}

/** Extends a leaving flow sideways to `x`. */
function extendTo(escape: Stub, x: number): void {
  escape.points.push({ x, y: lastPoint(escape.points).y });
}

/** The statement a chart node draws, or the compound statement whose junction it is. */
type Drawn = { stmt: Stmt; node: ChartNode };

class Builder {
  private readonly blocks: Map<NodeId, Block>;
  /** Each chart node's edges out, by its id. */
  private readonly out = new Map<ChartNodeId, FlowEdge[]>();
  /** The loops around the region being placed: a jump outside every loop is a box. */
  private loops = 0;

  constructor(
    private readonly program: Program,
    private readonly graph: FlowGraph,
    private readonly measure: Measure,
  ) {
    this.blocks = blocksById(program);
    for (const edge of graph.edges)
      this.out.set(edge.from, [...(this.out.get(edge.from) ?? []), edge]);
  }

  /** The graph's chart node `id`. */
  chartNode(id: ChartNodeId): ChartNode {
    const found = this.graph.nodes[id];
    if (!found) throw new Error(`no chart node ${id}`);
    return found;
  }

  /** The chart node `id` with the statement whose block it carries. */
  private drawn(id: ChartNodeId): Drawn {
    const node = this.chartNode(id);
    const stmt = node.block === null ? undefined : this.blocks.get(node.block);
    if (!stmt) throw new Error(`chart node ${id} has no statement`);
    return { stmt: stmt as Stmt, node };
  }

  /**
   * The graph's edge from `stub` to `to`, drawn from the stub along `rest`; throws when the graph
   * has no such edge, so the chart draws only the edges that the flow takes.
   */
  edge(stub: Stub, to: PlacedNode, rest: Point[], ends: EdgeEnds): ChartEdge {
    const flow = this.out
      .get(stub.from)
      ?.find((edge) => edge.to === to.id && edge.label === stub.label);
    if (!flow) throw new Error(`the flow graph has no edge ${stub.from} > ${to.id}`);
    return drawEdge(flow, this.chartNode(stub.from), stub, to, rest, ends);
  }

  /**
   * A back edge from below the body up the left lane to the loop's top, `rest` before the lane,
   * with its connector on `connector`. It ends in an arrowhead at the loop's top, the one junction
   * an edge reaches with one.
   */
  private backEdge(from: Stub, top: PlacedNode, rest: Point[], connector: "last" | "turn") {
    return this.edge(from, top, rest, { connector, label: "connector", arrow: true });
  }

  /**
   * A chart node with its text in lines. A diamond's lines start together right of its right
   * corner, the last one above its `No` edge; any other chart node centers its one line.
   */
  node(chartNode: ChartNode, lines: NotationSpan[][], y: number): PlacedNode {
    const { shape } = chartNode;
    const lineWidths = lines.map((line) => this.lineWidth(line));
    const width = Math.max(0, ...lineWidths);
    const padded =
      shape === "diamond"
        ? DIAMOND_WIDTH
        : shape === "terminal"
          ? Math.max(72, width + 40)
          : shape === "junction"
            ? 0
            : Math.max(96, width + 32);
    const w = 2 * Math.ceil(padded / 2);
    const spans = lines.flatMap((line, index) => {
      let dx = shape === "diamond" ? w + TEXT_GAP : (w - (lineWidths[index] ?? 0)) / 2;
      const dy =
        shape === "diamond"
          ? -CONDITION_RISE - (lines.length - 1 - index) * LINE
          : (index - (lines.length - 1) / 2) * LINE;
      return line.map((span) => {
        const placed: PlacedSpan = { ...span, dx, dy, w: this.measure(span) };
        dx += placed.w;
        return placed;
      });
    });
    const text = joinSpans(lines.flat());
    return { ...chartNode, text, spans, x: -w / 2, y, w, h: HEIGHT[shape] };
  }

  /** A junction of the graph at `y`. */
  private junction(id: ChartNodeId, y: number): PlacedNode {
    return this.node(this.chartNode(id), [], y);
  }

  /** The width of a line, without the space that ends it (`conditionLines()`). */
  private lineWidth(line: NotationSpan[]): number {
    const end = line.findLastIndex((span) => span.text.trim() !== "");
    return line.slice(0, end + 1).reduce((sum, span) => sum + this.measure(span), 0);
  }

  /**
   * A statement's chart node: its caption alone when it has one and holds no draft,
   * with `lines`, what it draws without its caption, as the title; otherwise `lines`.
   */
  private captioned(drawn: Drawn, lines: NotationSpan[][], y: number): PlacedNode {
    const { stmt, node } = drawn;
    if (stmt.caption === undefined || holdsDraft(stmt)) return this.node(node, lines, y);
    const placed = this.node(node, [[{ text: stmt.caption }]], y);
    return { ...placed, title: joinSpans(lines.flat()) };
  }

  /**
   * Places `region` with its entry at `at` and joins `stub` to it, by an edge whose ends `ends`
   * gives for the entry; returns what flows out.
   */
  private enter(
    stub: Stub,
    region: Frag,
    at: Point,
    into: Frag,
    to: { parent: NodeId; slot: RegionSlot; ends: (entry: PlacedNode) => EdgeEnds },
  ) {
    const first: Place = { parent: to.parent, slot: to.slot, index: 0 };
    if (region.entry === null) return { ...stub, place: first };
    shift(region, at.x, at.y);
    const entry = getEntryNode(region);
    into.nodes.push(...region.nodes);
    into.edges.push(
      this.edge({ ...stub, place: first }, entry, [entryPoint(entry)], to.ends(entry)),
      ...region.edges,
    );
    return region.out;
  }

  region(parts: FlowRegion, parent: RegionParent, slot: RegionSlot): Frag {
    const frag = emptyFrag();
    let y = 0;
    let out: Stub | null = null;
    for (const [index, part] of parts.entries()) {
      const placed = this.part(part);
      // The edge into a statement grows with its condition's lines (`getRise()`).
      if (index === 0) frag.above = placed.above;
      else y += placed.above;
      const child = shift(placed, 0, y);
      if (out && child.entry !== null) {
        const entry = getEntryNode(child);
        const place = { parent, slot, index };
        frag.edges.push(this.edge({ ...out, place }, entry, [entryPoint(entry)], intoEntry(entry)));
      }
      frag.entry ??= child.entry;
      frag.nodes.push(...child.nodes);
      frag.edges.push(...child.edges);
      frag.escapes.push(...child.escapes);
      frag.left = Math.max(frag.left, child.left);
      frag.right = Math.max(frag.right, child.right);
      frag.height = y + child.height;
      out = child.out;
      y += child.height + GAP_Y;
    }
    frag.out = out && { ...out, place: { parent, slot, index: parts.length } };
    for (const escape of frag.escapes) extendTo(escape, frag.right);
    return frag;
  }

  /** A part of a region: a box, a branch, or a loop. */
  private part(part: FlowPart): Frag {
    if ("node" in part) return this.box(this.drawn(part.node));
    if ("branch" in part) return this.branch(part.branch);
    return this.loop(part.loop);
  }

  /**
   * A box. Its edge leaves by the right for where a jump leads (`findJump()`), and that edge's
   * first 48 px lie inside the box's right extent.
   */
  private box(drawn: Drawn): Frag {
    const leaves = findJump(drawn.stmt, this.loops > 0) ?? null;
    const spans = notationSpans(drawn.stmt, this.program);
    const node = this.captioned(drawn, [spans], 0);
    const half = node.w / 2;
    return {
      left: half,
      right: leaves ? half + GAP_Y : half,
      height: node.h,
      above: 0,
      nodes: [node],
      edges: [],
      entry: node.id,
      out: leaves ? null : { from: node.id, points: [{ x: 0, y: node.h }], place: null },
      // A Return's or a jump's edge leaves by the chart node's right side.
      escapes: leaves
        ? [{ from: node.id, points: [{ x: half, y: node.h / 2 }], place: null, to: leaves }]
        : [],
    };
  }

  private diamond(drawn: Drawn, y: number): PlacedNode {
    return this.captioned(drawn, conditionLines(drawn.stmt, this.program), y);
  }

  /** The slots of a branch's regions, as its block definition's `flow` names them. */
  private branchSlots(stmt: Stmt): { yes: RegionSlot; no: RegionSlot } {
    const { flow } = getBlockDef(registryKey(stmt));
    if (!flow || !("branch" in flow)) throw new Error(`${stmt.id} is no branch`);
    return { yes: flow.branch.yes as RegionSlot, no: flow.branch.no as RegionSlot };
  }

  /** The slot of a loop's body, as its block definition's `flow` names it. */
  private bodySlot(stmt: Stmt): RegionSlot {
    const { flow } = getBlockDef(registryKey(stmt));
    if (flow && "loop" in flow) return flow.loop.body as RegionSlot;
    if (flow && "each" in flow) return flow.each.body as RegionSlot;
    throw new Error(`${stmt.id} is no loop`);
  }

  /**
   * `branch`: `Yes` straight down from the diamond's bottom corner, and `No` from its right corner
   * to a column on the right, past the condition and the `Yes` region, both regions starting on
   * one row and merging below.
   */
  private branch(part: Extract<FlowPart, { branch: unknown }>["branch"]): Frag {
    const cond = this.drawn(part.cond);
    const { stmt } = cond;
    const { yes: yesSlot, no: noSlot } = this.branchSlots(stmt);
    const d = this.diamond(cond, 0);
    const yes = this.region(part.yes, stmt.id, yesSlot);
    const no = this.region(part.no, stmt.id, noSlot);
    // Both edges grow when either region starts with a condition of several lines.
    const top = d.h + GAP_Y + Math.max(yes.above, no.above);
    // An empty region is a bare edge, with its connector and its label.
    const yesRight = Math.max(yes.right, LABEL);
    const noExtent = { left: Math.max(no.left, CONNECTOR / 2), right: Math.max(no.right, LABEL) };
    // The Yes region's flows to End run down a lane between the two regions.
    const lane = yes.escapes.length > 0 ? LANE : 0;
    const xNo = Math.max(rightOfAxis(d) + MARKS.margin, yesRight + GAP_X + lane + noExtent.left);
    const yMerge =
      yes.entry === null && no.entry === null ? top : top + Math.max(yes.height, no.height) + GAP_Y;
    const frag: Frag = {
      left: Math.max(d.w / 2, yes.left, CONNECTOR / 2),
      right: Math.max(rightOfAxis(d), xNo + noExtent.right),
      height: yMerge,
      above: getRise(d),
      nodes: [d],
      edges: [],
      entry: d.id,
      out: null,
      escapes: [],
    };
    // Both connectors stand on one row, where a 48 px edge into a chart node has it: the No
    // connector on the part of its edge that runs down, into a region or on to the merge.
    const row = d.h + (GAP_Y - ARROW) / 2;
    const yesConnector = { x: 0, y: row };
    const noConnector = { x: xNo, y: row };
    const yesStub: Stub = { from: d.id, label: "yes", points: [{ x: 0, y: d.h }], place: null };
    const noStub: Stub = {
      from: d.id,
      label: "no",
      points: [
        { x: d.w / 2, y: d.h / 2 },
        { x: xNo, y: d.h / 2 },
      ],
      place: null,
    };
    /** The ends of a branch's edge into its region, its connector at `connector`. */
    const intoRegion =
      (connector: Point) =>
      (entry: PlacedNode): EdgeEnds => ({
        connector,
        label: "connector",
        arrow: endsInArrowhead(entry),
      });
    const yesOut = this.enter(yesStub, yes, { x: 0, y: top }, frag, {
      parent: stmt.id,
      slot: yesSlot,
      ends: intoRegion(yesConnector),
    });
    const noOut = this.enter(noStub, no, { x: xNo, y: top }, frag, {
      parent: stmt.id,
      slot: noSlot,
      ends: intoRegion(noConnector),
    });

    if (part.merge !== undefined) {
      const merge = this.junction(part.merge, yMerge);
      frag.nodes.push(merge);
      /** The ends of the edge on to the merge: a branch's own edge, when its region is empty. */
      const intoMerge = (region: Frag, connector: Point): EdgeEnds =>
        region.entry === null ? { ...INTO_JUNCTION, connector } : INTO_JUNCTION;
      if (yesOut) {
        frag.edges.push(
          this.edge(yesOut, merge, [{ x: 0, y: yMerge }], intoMerge(yes, yesConnector)),
        );
      }
      const across = [
        { x: xNo, y: yMerge },
        { x: 0, y: yMerge },
      ];
      if (noOut) frag.edges.push(this.edge(noOut, merge, across, intoMerge(no, noConnector)));
      frag.out = { from: merge.id, points: [{ x: 0, y: yMerge }], place: null };
    }
    const xLane = yes.right + LANE / 2;
    const below = yMerge + LANE / 2;
    for (const escape of yes.escapes) {
      const from = lastPoint(escape.points);
      escape.points.push(
        { x: xLane, y: from.y },
        { x: xLane, y: below },
        { x: frag.right, y: below },
      );
      frag.height = yMerge + LANE;
    }
    for (const escape of no.escapes) extendTo(escape, frag.right);
    frag.escapes.push(...yes.escapes, ...no.escapes);
    return frag;
  }

  /**
   * A loop: its top, a junction above the diamond where the loop is entered, Yes down into the
   * body, back edges up the left lane to the top, No down the right lane to the exit below the
   * loop. A loop over values asks its check in the diamond and adds its take between the check
   * and the body.
   */
  private loop(part: Extract<FlowPart, { loop: unknown }>["loop"]): Frag {
    const frag = emptyFrag();
    const check = this.placeLoopCheck(part.check, frag);
    const { stmt } = this.drawn(part.check);
    const top = this.junction(part.top, check.y - TOP_RISE);
    frag.nodes.push(top);
    frag.entry = top.id;
    frag.edges.push(
      this.edge(
        { from: top.id, points: [entryPoint(top)], place: null },
        check,
        [entryPoint(check)],
        INTO_CHART_NODE,
      ),
    );
    const take = part.take === undefined ? null : this.placeLoopTake(part.take, frag, check);
    const body = this.placeLoopBody(part.body, stmt.id, this.bodySlot(stmt), frag, check, take);
    // Jumps reaching this loop are its own: an inner loop has routed those for itself.
    const bodyEscapes = groupEscapes(body);
    const lanes = loopLanes(check, take, body, bodyEscapes);

    this.routeBackEdges(frag, top, body, bodyEscapes, lanes);
    frag.out = this.routeLoopExit(part.exit, frag, check, bodyEscapes, lanes);
    frag.height = lanes.yBelow;
    frag.above = getRise(check);
    frag.left = -lanes.xBack + 4;
    frag.right = lanes.xNo + 4;
    for (const escape of bodyEscapes.returns) extendTo(escape, frag.right);
    frag.escapes.push(...bodyEscapes.returns);
    return frag;
  }

  /**
   * Places the diamond where the loop asks: a loop over values' check, which shows the loop's
   * caption, or a `loop`'s own diamond.
   */
  private placeLoopCheck(id: ChartNodeId, frag: Frag): PlacedNode {
    const drawn = this.drawn(id);
    const check =
      drawn.node.part === "check"
        ? this.captioned(drawn, [loopPartSpans(drawn.stmt, "check", this.program)], 0)
        : this.diamond(drawn, 0);
    frag.nodes.push(check);
    return check;
  }

  /**
   * Places a loop over values' take 24 px below its check, on an edge with no connector, because no
   * statement can stand there, and `Yes` at the middle of that edge.
   */
  private placeLoopTake(id: ChartNodeId, frag: Frag, check: PlacedNode): PlacedNode {
    const below = check.y + check.h;
    const drawn = this.drawn(id);
    const spans = loopPartSpans(drawn.stmt, "take", this.program);
    const take = this.node(drawn.node, [spans], below + EDGE);
    frag.nodes.push(take);
    const yes: Stub = { from: check.id, label: "yes", points: [{ x: 0, y: below }], place: null };
    const label: LabelAt = { x: LABEL_OFFSET, y: below + EDGE / 2, align: "start" };
    frag.edges.push(this.edge(yes, take, [{ x: 0, y: take.y }], { ...INTO_CHART_NODE, label }));
    return take;
  }

  /** Places the body below the take, or below the check by `Yes` when the loop has no take. */
  private placeLoopBody(
    parts: FlowRegion,
    parent: NodeId,
    slot: RegionSlot,
    frag: Frag,
    check: PlacedNode,
    take: PlacedNode | null,
  ): LoopBody {
    this.loops += 1;
    const region = this.region(parts, parent, slot);
    this.loops -= 1;
    const above = take ?? check;
    const y = above.y + above.h + GAP_Y + region.above;
    const into: Stub = take
      ? { from: take.id, points: [{ x: 0, y: take.y + take.h }], place: null }
      : { from: check.id, label: "yes", points: [{ x: 0, y: check.y + check.h }], place: null };
    const out = this.enter(into, region, { x: 0, y }, frag, { parent, slot, ends: intoEntry });
    return { region, out, y };
  }

  /**
   * Routes the back edges to the loop's top: from the end of the body, with the connector after
   * the body, and from each `next` jump down its lane, which joins the left lane on the row where
   * the back edges turn.
   */
  private routeBackEdges(
    frag: Frag,
    top: PlacedNode,
    body: LoopBody,
    bodyEscapes: BodyEscapes,
    lanes: LoopLanes,
  ): void {
    const { xNext, yTurn } = lanes;
    const up = backLane(top, lanes);
    if (body.out) {
      frag.edges.push(this.backEdge(body.out, top, [{ x: 0, y: yTurn }, ...up], "turn"));
    }
    for (const escape of bodyEscapes.nextJumps) {
      extendTo(escape, xNext);
      frag.edges.push(this.backEdge(escape, top, [{ x: xNext, y: yTurn }, ...up], "last"));
    }
  }

  /**
   * Routes `No` from the check down the right lane to the exit below the loop, where every `exit`
   * jump meets it. Returns the flow that goes on past the loop.
   */
  private routeLoopExit(
    id: ChartNodeId,
    frag: Frag,
    check: PlacedNode,
    bodyEscapes: BodyEscapes,
    lanes: LoopLanes,
  ): Stub {
    const { xNo, yBelow } = lanes;
    const y = check.y + check.h / 2;
    const no: Stub = {
      from: check.id,
      label: "no",
      points: [
        { x: check.w / 2, y },
        { x: xNo, y },
        { x: xNo, y: yBelow },
      ],
      place: null,
    };
    // Its edge has no connector inside the loop, so `No` stands on the condition's last line, in
    // the middle of the edge's part past the marks' column.
    const label: LabelAt = {
      x: (rightOfAxis(check) + xNo) / 2,
      y: y - CONDITION_RISE,
      align: "middle",
    };
    const exit = this.junction(id, yBelow);
    frag.nodes.push(exit);
    frag.edges.push(this.edge(no, exit, [{ x: 0, y: yBelow }], { ...INTO_JUNCTION, label }));
    for (const escape of bodyEscapes.exitJumps) {
      extendTo(escape, xNo);
      const down = [
        { x: xNo, y: yBelow },
        { x: 0, y: yBelow },
      ];
      frag.edges.push(this.edge(escape, exit, down, INTO_JUNCTION));
    }
    return { from: exit.id, points: [{ x: 0, y: yBelow }], place: null };
  }
}

/** The routine whose graph `start` begins: the function that `Start` carries, or `main`. */
const toRoutine = (start: ChartNode): Routine => start.block ?? "main";

/** The chart of the routine whose flow graph `graph` is, every chart node and edge placed. */
export function layout(program: Program, graph: FlowGraph, opts: LayoutOptions): ChartLayout {
  const builder = new Builder(program, graph, opts.measure);
  const frag = emptyFrag();
  const [startNode] = graph.nodes;
  const endNode = graph.nodes.at(-1);
  if (!startNode || !endNode) throw new Error("a flow graph without Start or End");
  const routine = toRoutine(startNode);
  const fn = program.functions.find((each) => each.id === routine);

  const startSpans = fn
    ? filledSpans(CHART_TEXT.functionStart, () => [
        { text: `${fn.name}(${fn.params.join(SEPARATOR)})` },
      ])
    : [{ text: CHART_TEXT.start }];
  const start = builder.node(startNode, [startSpans], 0);
  frag.nodes.push(start);
  let out: Stub | null = { from: start.id, points: [{ x: 0, y: start.h }], place: null };
  let y = start.h;
  let half = start.w / 2;

  // The Input chart nodes follow `Start` in the order of the inputs, and the edges into and
  // between them carry no connector.
  const inputNodes = graph.nodes.filter((node) => node.part === "input");
  for (const [index, chartNode] of inputNodes.entries()) {
    const input = program.inputs[index];
    if (!input) throw new Error(`no input for Input chart node ${chartNode.id}`);
    y += EDGE;
    const spans = inputSpans(input.name, inputValue(opts.inputs, input.name));
    const node = builder.node(chartNode, [spans], y);
    frag.nodes.push(node);
    frag.edges.push(builder.edge(out, node, [{ x: 0, y }], INTO_CHART_NODE));
    out = { from: node.id, points: [{ x: 0, y: y + node.h }], place: null };
    y += node.h;
    half = Math.max(half, node.w / 2);
  }
  const slot = fn ? "body" : "main";
  const body = builder.region(graph.region, routine, slot);
  y += GAP_Y + body.above;
  const first: Place = { parent: routine, slot, index: 0 };
  if (body.entry === null) out = { ...out, place: first };
  else {
    shift(body, 0, y);
    const entry = getEntryNode(body);
    frag.nodes.push(...body.nodes);
    frag.edges.push(
      builder.edge({ ...out, place: first }, entry, [entryPoint(entry)], intoEntry(entry)),
      ...body.edges,
    );
    out = body.out;
    y += body.height + GAP_Y;
  }

  const end = builder.node(endNode, [[{ text: CHART_TEXT.end }]], y);
  frag.nodes.push(end);
  if (out) frag.edges.push(builder.edge(out, end, [{ x: 0, y }], INTO_CHART_NODE));
  half = Math.max(half, end.w / 2);

  // Every Return leads to End, down one trunk to the right of the whole chart.
  const left = Math.max(half, body.left);
  let right = Math.max(half, body.right);
  if (body.escapes.length > 0) {
    const trunk = right + LANE;
    const yEnd = y + end.h / 2;
    for (const escape of body.escapes) {
      const into = [
        { x: trunk, y: lastPoint(escape.points).y },
        { x: trunk, y: yEnd },
        { x: end.w / 2, y: yEnd },
      ];
      frag.edges.push(builder.edge(escape, end, into, INTO_CHART_NODE));
    }
    right = trunk + 4;
  }

  shift(frag, left, 0);
  return { nodes: frag.nodes, edges: frag.edges, width: left + right, height: y + end.h };
}

/** The junctions that two or more edges reach, which the chart draws as dots (`chart.md`, Shapes, Edges). */
export function toJoins(chart: ChartLayout): Set<ChartNodeId> {
  const reaching = new Map<ChartNodeId, number>();
  for (const edge of chart.edges) reaching.set(edge.to, (reaching.get(edge.to) ?? 0) + 1);
  return new Set(
    chart.nodes
      .filter((node) => node.shape === "junction" && (reaching.get(node.id) ?? 0) >= 2)
      .map((node) => node.id),
  );
}
