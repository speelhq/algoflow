// The chart's layout, computed and never placed by hand. Every statement
// becomes a fragment around a vertical axis with a left and a right extent; a region stacks
// its fragments on one axis, a branch leads Yes straight down from its diamond and No from its
// right corner to a column on the right, both regions starting on one row, and a loop keeps a
// lane on its left for the back edge and one on its right for the No edge. A fragment's lanes
// lie inside its own extents, so nested lanes never collide. A diamond's condition stands on its
// right, above its No edge, inside the fragment's right extent.
// A `Return` and a jump leave by the right: a `Return` for `End`, a jump for its loop, whose
// `next` lane and `No` lane take it to the next pass or past the loop.
// Reads `def.chart`, `def.requires`, and the regions of a statement, never a type.
import { inputValue } from "@/lang/data";
import type { Data, Name, NodeId, Place, Program, RegionParent, Routine, Stmt } from "@/lang/types";
import { findRoutineDef, bodyRegions, routineStmts } from "@/lang/walk";
import { getBlockDef, registryKey } from "@/blocks/registry";
import {
  CHART_TEXT,
  generatedSpans,
  holdsDraft,
  inputSpans,
  joinSpans,
  conditionLines,
  notationSpans,
  type NotationSpan,
  SEPARATOR,
  filledSpans,
} from "./text";

export type Point = { x: number; y: number };
export type Shape = "terminal" | "input" | "box" | "diamond" | "junction";
export type ChartNode = {
  /**
   * A statement's id, `<id>:init|check|update|top|merge|exit|next` for its other chart nodes,
   * `start`, `end`, or `input:<name>`.
   */
  id: string;
  /**
   * Its owner, the statement or function that stands for it (`chart.md`, Shapes): a function
   * chart's `Start` has its function; `main`'s `Start`, `End`, and inputs have none.
   */
  owner: NodeId | null;
  role:
    | "start"
    | "end"
    | "input"
    | "stmt"
    | "init"
    | "check"
    | "update"
    | "top"
    | "merge"
    | "exit"
    | "next";
  shape: Shape;
  /** Drawn gray, not selectable on its own. */
  generated: boolean;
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
export type ChartEdge = {
  /** `<from>><to>`, with `:<label>` when labeled. */
  id: string;
  from: string;
  to: string;
  label?: "yes" | "no";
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
export type ChartLayout = { nodes: ChartNode[]; edges: ChartEdge[]; width: number; height: number };
/** The width of a span's text in px, in the typeface and weight the chart draws it in. */
export type Measure = (span: NotationSpan) => number;
export type LayoutOptions = {
  routine: Routine;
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
/** A counted loop's init to its top junction, on the 24 px edge to its diamond. */
const TOP_DROP = 10;
/** A back edge's turn below a loop's update, and the loop's `No` row below that turn. */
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
export function toRowBox(node: ChartNode): { x: number; y: number; w: number; h: number } {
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
export function rightOfAxis(node: ChartNode): number {
  const box = toRowBox(node);
  return box.x + box.w - (node.x + node.w / 2);
}

/**
 * The middle of the marks' column on the row of a diamond's condition's line whose spans stand
 * `dy` from the diamond's middle.
 */
export function toMarkCenter(node: ChartNode, dy: number): Point {
  const box = toRowBox(node);
  return { x: box.x + box.w - MARKS.width / 2, y: node.y + node.h / 2 + dy };
}

/**
 * How much longer the edge into a chart node is: one line's pitch for each line of a condition
 * past the first, so that its first line stays clear of the chart node above.
 */
function getRise(node: ChartNode): number {
  const lines = new Set(node.spans.map((span) => span.dy)).size;
  return node.shape === "diamond" ? LINE * Math.max(0, lines - 1) : 0;
}

/** Where a flow that leaves its region goes: `End`, past its loop, or into the loop's next pass. */
type Leave = "end" | "exit" | "next";
/** A flow that still needs its target: the points so far, and the place its edge will carry. */
type Stub = {
  from: string;
  label?: "yes" | "no";
  points: Point[];
  place: Place | null;
  /** For a flow leaving its region, where it goes. */
  to?: Leave;
  /** Where its connector sits, when its route sets it rather than its segments. */
  anchor?: Point;
  /** Where its label stands, when its route sets it rather than its connector. */
  labelAt?: LabelAt;
};
type Frag = {
  left: number;
  right: number;
  height: number;
  /** How much longer the edge into the fragment is (`getRise()`). */
  above: number;
  nodes: ChartNode[];
  edges: ChartEdge[];
  /** The chart node an incoming edge ends on, at the fragment's (0, 0); null for an empty region. */
  entry: string | null;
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
function getEntryNode(frag: Frag): ChartNode {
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
    shiftPoints([...stub.points, ...(stub.labelAt ? [stub.labelAt] : [])], dx, dy);
    if (stub.anchor) shiftPoints([stub.anchor], dx, dy);
  }
  return frag;
}

/**
 * The segment of an edge that carries its connector: its last vertical segment; its first
 * segment for a flow leaving sideways, whose vertical segment is far from its chart node; or, for
 * a back edge, the segment that reaches its turn, the first point the back edge adds.
 */
type AnchorAt = "last" | "start" | "turn";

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

function edge(
  stub: Stub,
  to: ChartNode,
  rest: Point[],
  opts: { anchor?: AnchorAt } = {},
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
  const at = opts.anchor ?? "last";
  const end = at === "turn" ? turn : at === "start" ? 1 : lastVertical;
  // The flow goes on through a junction; `backEdge()` alone ends in one with an arrowhead.
  const arrow = to.shape !== "junction";
  const anchor = stub.anchor ? { ...stub.anchor } : anchorPoint(points, end, arrow);
  const made: ChartEdge = {
    id: `${stub.from}>${to.id}${stub.label ? `:${stub.label}` : ""}`,
    from: stub.from,
    to: to.id,
    points,
    place: stub.place,
    anchor,
    arrow,
  };
  if (stub.label) {
    made.label = stub.label;
    made.labelAt = stub.labelAt
      ? { ...stub.labelAt }
      : { x: anchor.x + LABEL_OFFSET, y: anchor.y, align: "start" };
  }
  return made;
}

/** The `chart` form of a loop's block definition (`chart.md`, Shapes). */
type LoopForm = "checked" | "counted";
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

/** The lanes around a loop's check, its placed body, its update, and the flows leaving its body. */
function loopLanes(
  check: ChartNode,
  body: LoopBody,
  update: ChartNode | null,
  bodyEscapes: BodyEscapes,
): LoopLanes {
  const bodyBottom = body.region.entry === null ? check.y + check.h : body.y + body.region.height;
  const bottom = update ? update.y + update.h : bodyBottom;
  // A checked loop's back edge carries the connector after the body when the body flows out.
  const carries = update === null && body.out !== null;
  const yTurn = bottom + (carries ? GAP_Y : TURN);
  const half = Math.max(check.w / 2, update ? update.w / 2 : 0);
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

/** The back edge from below the body up the left lane to the loop's top. */
function backEdge(from: Stub, top: ChartNode, lanes: LoopLanes): ChartEdge {
  const { xBack, yTurn } = lanes;
  const up = [
    { x: 0, y: yTurn },
    { x: xBack, y: yTurn },
    { x: xBack, y: top.y },
    { x: 0, y: top.y },
  ];
  // It ends in an arrowhead at the loop's top, the one junction an edge reaches with one, and
  // its connector stands on the segment that reaches its turn, which the arrowhead leaves alone.
  return { ...edge(from, top, up, { anchor: "turn" }), arrow: true };
}

/**
 * Routes every `next` jump of a counted loop down its lane to the update, where the next pass
 * starts. Returns the update's own flow, which goes up the back edge.
 */
function routeNextToUpdate(
  frag: Frag,
  update: ChartNode,
  bodyEscapes: BodyEscapes,
  lanes: LoopLanes,
): Stub {
  const { xNext } = lanes;
  const y = update.y + update.h / 2;
  for (const escape of bodyEscapes.nextJumps) {
    extendTo(escape, xNext);
    const into = [
      { x: xNext, y },
      { x: update.w / 2, y },
    ];
    frag.edges.push(edge(escape, update, into, { anchor: "start" }));
  }
  return { from: update.id, points: [{ x: 0, y: update.y + update.h }], place: null };
}

/** Extends a leaving flow sideways to `x`. */
function extendTo(escape: Stub, x: number): void {
  escape.points.push({ x, y: lastPoint(escape.points).y });
}

class Builder {
  /** Loops around the statement being placed: a jump outside every loop is an ordinary box. */
  private depth = 0;

  constructor(
    private readonly program: Program,
    private readonly measure: Measure,
  ) {}

  /**
   * A chart node with its text in lines. A diamond's lines start together right of its right
   * corner, the last one above its `No` edge; any other chart node centers its one line.
   */
  node(
    id: string,
    owner: NodeId | null,
    role: ChartNode["role"],
    shape: Shape,
    lines: NotationSpan[][],
    y: number,
  ): ChartNode {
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
    const generated = role === "init" || role === "check" || role === "update";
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
    return { id, owner, role, shape, generated, text, spans, x: -w / 2, y, w, h: HEIGHT[shape] };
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
  private captioned(
    stmt: Stmt,
    id: string,
    role: ChartNode["role"],
    shape: Shape,
    lines: NotationSpan[][],
    y: number,
  ): ChartNode {
    if (stmt.caption === undefined || holdsDraft(stmt)) {
      return this.node(id, stmt.id, role, shape, lines, y);
    }
    const node = this.node(id, stmt.id, role, shape, [[{ text: stmt.caption }]], y);
    return { ...node, title: joinSpans(lines.flat()) };
  }

  /** Places `region` with its entry at `at` and joins `stub` to it; returns what flows out. */
  private enter(stub: Stub, region: Frag, at: Point, into: Frag, parent: NodeId, slot: RegionSlot) {
    const first: Place = { parent, slot, index: 0 };
    if (region.entry === null) return { ...stub, place: first };
    shift(region, at.x, at.y);
    into.nodes.push(...region.nodes);
    into.edges.push(edge({ ...stub, place: first }, getEntryNode(region), [at]), ...region.edges);
    return region.out;
  }

  region(stmts: Stmt[], parent: RegionParent, slot: RegionSlot): Frag {
    const frag = emptyFrag();
    let y = 0;
    let out: Stub | null = null;
    for (const [index, stmt] of stmts.entries()) {
      const placed = this.statement(stmt);
      // The edge into a statement grows with its condition's lines (`getRise()`).
      if (index === 0) frag.above = placed.above;
      else y += placed.above;
      const child = shift(placed, 0, y);
      if (out && child.entry !== null) {
        frag.edges.push(
          edge({ ...out, place: { parent, slot, index } }, getEntryNode(child), [{ x: 0, y }]),
        );
      }
      frag.entry ??= child.entry;
      frag.nodes.push(...child.nodes);
      frag.edges.push(...child.edges);
      // Nothing falls out of a Return, so its edge to End carries the place after it.
      if (child.out === null && child.escapes.length === 1 && child.nodes.length === 1) {
        const [escape] = child.escapes;
        if (escape) escape.place = { parent, slot, index: index + 1 };
      }
      frag.escapes.push(...child.escapes);
      frag.left = Math.max(frag.left, child.left);
      frag.right = Math.max(frag.right, child.right);
      frag.height = y + child.height;
      out = child.out;
      y += child.height + GAP_Y;
    }
    frag.out = out && { ...out, place: { parent, slot, index: stmts.length } };
    for (const escape of frag.escapes) extendTo(escape, frag.right);
    return frag;
  }

  private slotRegion(stmt: Stmt, slot: string): Frag {
    const stmts = bodyRegions(stmt).find((region) => region.slot === slot)?.stmts ?? [];
    return this.region(stmts, stmt.id, slot as RegionSlot);
  }

  statement(stmt: Stmt): Frag {
    const def = getBlockDef(registryKey(stmt));
    const chart = def.chart;
    if (!chart) return this.box(stmt, def.requires === "function" ? "end" : null);
    if ("jump" in chart) return this.box(stmt, this.depth > 0 ? chart.jump : null);
    if ("branch" in chart) return this.branch(stmt, chart.branch);
    return "checked" in chart
      ? this.loop(stmt, chart.checked.body, "checked")
      : this.loop(stmt, chart.counted.body, "counted");
  }

  /**
   * A box; `leaves` names where its edge goes when it is not to the next chart node. That edge
   * leaves by the right, and its first 48 px, which carry its connector, lie inside the box's
   * right extent.
   */
  private box(stmt: Stmt, leaves: Leave | null): Frag {
    const spans = notationSpans(stmt, this.program);
    const node = this.captioned(stmt, stmt.id, "stmt", "box", [spans], 0);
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

  private diamond(stmt: Stmt, y: number): ChartNode {
    const lines = conditionLines(stmt, this.program);
    return this.captioned(stmt, stmt.id, "stmt", "diamond", lines, y);
  }

  /**
   * `branch`: `Yes` straight down from the diamond's bottom corner, and `No` from its right corner
   * to a column on the right, past the condition and the `Yes` region, both regions starting on
   * one row and merging below.
   */
  private branch(stmt: Stmt, slots: { yes: string; no: string }): Frag {
    const d = this.diamond(stmt, 0);
    const yes = this.slotRegion(stmt, slots.yes);
    const no = this.slotRegion(stmt, slots.no);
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
    // The No connector stands on the row of the Yes connector, on the part of its edge that runs
    // down.
    const row = d.h + (GAP_Y - ARROW) / 2;
    const yesStub: Stub = {
      from: d.id,
      label: "yes",
      points: [{ x: 0, y: d.h }],
      place: null,
      anchor: { x: 0, y: row },
    };
    const noStub: Stub = {
      from: d.id,
      label: "no",
      points: [
        { x: d.w / 2, y: d.h / 2 },
        { x: xNo, y: d.h / 2 },
      ],
      place: null,
      anchor: { x: xNo, y: row },
    };
    const yesSlot = slots.yes as RegionSlot;
    const noSlot = slots.no as RegionSlot;
    const yesOut = this.enter(yesStub, yes, { x: 0, y: top }, frag, stmt.id, yesSlot);
    const noOut = this.enter(noStub, no, { x: xNo, y: top }, frag, stmt.id, noSlot);

    if (yesOut || noOut) {
      const merge = this.node(`${stmt.id}:merge`, stmt.id, "merge", "junction", [], yMerge);
      frag.nodes.push(merge);
      if (yesOut) frag.edges.push(edge(yesOut, merge, [{ x: 0, y: yMerge }]));
      const across = [
        { x: xNo, y: yMerge },
        { x: 0, y: yMerge },
      ];
      if (noOut) frag.edges.push(edge(noOut, merge, across));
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
   * `checked` and `counted`: the loop's top, a junction above the diamond, Yes down into the
   * body, a back edge up the left lane, No down the right lane and on past the loop. A counted
   * loop adds its generated init before the top and its update after the body.
   */
  private loop(stmt: Stmt, slot: string, form: LoopForm): Frag {
    const frag = emptyFrag();
    const init = form === "counted" ? this.placeLoopInit(stmt, frag) : null;
    const check = this.placeLoopCheck(stmt, form, frag, init);
    frag.entry = (init ?? check).id;
    const body = this.placeLoopBody(stmt, slot as RegionSlot, frag, check);
    const update = form === "counted" ? this.placeLoopUpdate(stmt, frag, body) : null;
    // Jumps reaching this loop are its own: an inner loop has routed those for itself.
    const bodyEscapes = groupEscapes(body);
    const lanes = loopLanes(check, body, update, bodyEscapes);

    const backStart = update
      ? routeNextToUpdate(frag, update, bodyEscapes, lanes)
      : this.routeNextToBackEdge(stmt, frag, body, bodyEscapes, lanes);
    if (backStart)
      frag.edges.push(backEdge(backStart, this.placeLoopTop(stmt, frag, check, init), lanes));
    frag.out = this.routeLoopExit(stmt, frag, check, bodyEscapes, lanes);
    frag.height = lanes.yBelow;
    frag.above = init ? 0 : getRise(check);
    const widest = init ? init.w / 2 : 0;
    frag.left = Math.max(-lanes.xBack + 4, widest);
    frag.right = Math.max(lanes.xNo + 4, widest);
    for (const escape of bodyEscapes.returns) extendTo(escape, frag.right);
    frag.escapes.push(...bodyEscapes.returns);
    return frag;
  }

  /** Places a counted loop's generated init, where the loop is entered. */
  private placeLoopInit(stmt: Stmt, frag: Frag): ChartNode {
    const spans = generatedSpans(stmt, "init", this.program);
    const init = this.node(`${stmt.id}:init`, stmt.id, "init", "box", [spans], 0);
    frag.nodes.push(init);
    return init;
  }

  /**
   * Places the diamond: a counted loop's generated check 24 px below its init, lower by its
   * condition's rise (`getRise()`), or a checked loop's own diamond where the loop is entered.
   */
  private placeLoopCheck(
    stmt: Stmt,
    form: LoopForm,
    frag: Frag,
    init: ChartNode | null,
  ): ChartNode {
    const check =
      form === "counted"
        ? this.captioned(
            stmt,
            `${stmt.id}:check`,
            "check",
            "diamond",
            [generatedSpans(stmt, "check", this.program)],
            0,
          )
        : this.diamond(stmt, 0);
    if (init) check.y = init.h + EDGE + getRise(check);
    frag.nodes.push(check);
    return check;
  }

  /**
   * Places the loop's top, where its back edge joins: on a counted loop's edge from its init,
   * 10 px below the init, joined to both, or on the edge that enters a checked loop, 14 px above
   * the diamond, below that edge's connector.
   */
  private placeLoopTop(
    stmt: Stmt,
    frag: Frag,
    check: ChartNode,
    init: ChartNode | null,
  ): ChartNode {
    const y = init ? init.h + TOP_DROP : check.y - (EDGE - TOP_DROP);
    const top = this.node(`${stmt.id}:top`, stmt.id, "top", "junction", [], y);
    frag.nodes.push(top);
    if (init) {
      const from: Stub = { from: init.id, points: [{ x: 0, y: init.h }], place: null };
      frag.edges.push(edge(from, top, [{ x: 0, y }]));
      const down: Stub = { from: top.id, points: [{ x: 0, y }], place: null };
      frag.edges.push(edge(down, check, [{ x: 0, y: check.y }]));
    }
    return top;
  }

  /**
   * Places the body below the check, joined to it by `Yes`, one loop deeper, so its jumps go to
   * this loop.
   */
  private placeLoopBody(stmt: Stmt, slot: RegionSlot, frag: Frag, check: ChartNode): LoopBody {
    this.depth += 1;
    const region = this.slotRegion(stmt, slot);
    this.depth -= 1;
    const y = check.y + check.h + GAP_Y + region.above;
    const yes: Stub = {
      from: check.id,
      label: "yes",
      points: [{ x: 0, y: check.y + check.h }],
      place: null,
    };
    const out = this.enter(yes, region, { x: 0, y }, frag, stmt.id, slot);
    return { region, out, y };
  }

  /** Places a counted loop's generated update below the body, or in its place when it is empty. */
  private placeLoopUpdate(stmt: Stmt, frag: Frag, body: LoopBody): ChartNode {
    const y = body.region.entry === null ? body.y : body.y + body.region.height + GAP_Y;
    const spans = generatedSpans(stmt, "update", this.program);
    const update = this.node(`${stmt.id}:update`, stmt.id, "update", "box", [spans], y);
    frag.nodes.push(update);
    if (body.out) frag.edges.push(edge(body.out, update, [{ x: 0, y }]));
    return update;
  }

  /**
   * Routes every `next` jump of a checked loop down its lane to a `next` junction where the back
   * edge starts, when the body has one. Returns the flow that goes up the back edge.
   */
  private routeNextToBackEdge(
    stmt: Stmt,
    frag: Frag,
    body: LoopBody,
    bodyEscapes: BodyEscapes,
    lanes: LoopLanes,
  ): Stub | null {
    const { nextJumps } = bodyEscapes;
    const { xNext, yTurn } = lanes;
    if (nextJumps.length === 0) return body.out;
    const next = this.node(`${stmt.id}:next`, stmt.id, "next", "junction", [], yTurn);
    frag.nodes.push(next);
    for (const escape of nextJumps) {
      extendTo(escape, xNext);
      const into = [
        { x: xNext, y: yTurn },
        { x: 0, y: yTurn },
      ];
      frag.edges.push(edge(escape, next, into, { anchor: "start" }));
    }
    if (body.out) frag.edges.push(edge(body.out, next, [{ x: 0, y: yTurn }]));
    return { from: next.id, points: [{ x: 0, y: yTurn }], place: null };
  }

  /**
   * Routes `No` from the check down the right lane to below the loop, where every `exit` jump
   * meets it at an `exit` junction. Returns the flow that goes on past the loop.
   */
  private routeLoopExit(
    stmt: Stmt,
    frag: Frag,
    check: ChartNode,
    bodyEscapes: BodyEscapes,
    lanes: LoopLanes,
  ): Stub {
    const { exitJumps } = bodyEscapes;
    const { xNo, yBelow } = lanes;
    const y = check.y + check.h / 2;
    const no: Stub = {
      from: check.id,
      label: "no",
      points: [
        { x: check.w / 2, y },
        { x: xNo, y },
        { x: xNo, y: yBelow },
        { x: 0, y: yBelow },
      ],
      place: null,
      // Its edge has no connector inside the loop, so `No` stands on the condition's last line,
      // in the middle of the edge's part past the marks' column.
      labelAt: { x: (rightOfAxis(check) + xNo) / 2, y: y - CONDITION_RISE, align: "middle" },
    };
    if (exitJumps.length === 0) return no;
    const exit = this.node(`${stmt.id}:exit`, stmt.id, "exit", "junction", [], yBelow);
    frag.nodes.push(exit);
    frag.edges.push(edge(no, exit, []));
    for (const escape of exitJumps) {
      extendTo(escape, xNo);
      const down = [
        { x: xNo, y: yBelow },
        { x: 0, y: yBelow },
      ];
      frag.edges.push(edge(escape, exit, down, { anchor: "start" }));
    }
    return { from: exit.id, points: [{ x: 0, y: yBelow }], place: null };
  }
}

/**
 * The chart of `main` or of one function, every chart node and edge placed; undefined for a
 * routine that names no function.
 */
export function layout(program: Program, opts: LayoutOptions): ChartLayout | undefined {
  const def = findRoutineDef(program, opts.routine);
  if (def === undefined) return undefined;
  const fn = def === "main" ? undefined : def;
  const builder = new Builder(program, opts.measure);
  const frag = emptyFrag();

  const startSpans = fn
    ? filledSpans(CHART_TEXT.functionStart, () => [
        { text: `${fn.name}(${fn.params.join(SEPARATOR)})` },
      ])
    : [{ text: CHART_TEXT.start }];
  const start = builder.node("start", fn ? fn.id : null, "start", "terminal", [startSpans], 0);
  frag.nodes.push(start);
  let out: Stub | null = { from: start.id, points: [{ x: 0, y: start.h }], place: null };
  let y = start.h;
  let half = start.w / 2;

  // The edges into and between the Input chart nodes carry no connector.
  for (const input of fn ? [] : program.inputs) {
    y += EDGE;
    const spans = inputSpans(input.name, inputValue(opts.inputs, input.name));
    const node = builder.node(`input:${input.name}`, null, "input", "input", [spans], y);
    frag.nodes.push(node);
    frag.edges.push(edge(out, node, [{ x: 0, y }]));
    out = { from: node.id, points: [{ x: 0, y: y + node.h }], place: null };
    y += node.h;
    half = Math.max(half, node.w / 2);
  }
  const slot = fn ? "body" : "main";
  const body = builder.region(routineStmts(program, def), opts.routine, slot);
  y += GAP_Y + body.above;
  const first: Place = { parent: opts.routine, slot, index: 0 };
  if (body.entry === null) out = { ...out, place: first };
  else {
    shift(body, 0, y);
    frag.nodes.push(...body.nodes);
    frag.edges.push(
      edge({ ...out, place: first }, getEntryNode(body), [{ x: 0, y }]),
      ...body.edges,
    );
    out = body.out;
    y += body.height + GAP_Y;
  }

  const end = builder.node("end", null, "end", "terminal", [[{ text: CHART_TEXT.end }]], y);
  frag.nodes.push(end);
  if (out) frag.edges.push(edge(out, end, [{ x: 0, y }]));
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
      frag.edges.push(edge(escape, end, into, { anchor: "start" }));
    }
    right = trunk + 4;
  }

  shift(frag, left, 0);
  return { nodes: frag.nodes, edges: frag.edges, width: left + right, height: y + end.h };
}
