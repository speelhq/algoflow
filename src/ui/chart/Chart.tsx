// The flowchart as SVG from `layout()`. Shapes come from `ChartNode.shape`
// and never from a block type. An HTML layer over the SVG,
// under the same scale, holds the parts a learner interacts with (the Input chart nodes' menus,
// the connectors, the editor) and the anchor of a diagnostic's message beside its chart node. Below
// the chart, one bar holds what the canvas puts at its left (the path bar) and the zoom at its
// right.
import { useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { PreviewCard } from "@base-ui/react/preview-card";
import { ChevronDownIcon, MinusIcon, PlusIcon } from "lucide-react";
import { t } from "@/i18n/t";
import type { NodeId } from "@/lang/types";
import { cn } from "@/lib/utils";
import { EDITOR_GAP, editorWidthPx } from "@/ui/editor/size";
import { useElementSize } from "@/ui/hooks/useElementSize";
import { isHovering } from "@/ui/app/touch";
import { Button } from "@/ui/primitives/button";
import { MarkIcon } from "@/ui/run/MarkIcon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/primitives/dropdown-menu";
import { ChartDrag, DropZone, useNodeDrag, type DragState, type Moves } from "./drag";
import {
  ARROW,
  findBlockNode,
  ROW,
  toJoins,
  toMarkCenter,
  toNodeKey,
  toRowBox,
  type ChartEdge,
  type ChartLayout,
  type PlacedNode,
  type PlacedSpan,
  type Point,
} from "./layout";
import type { Path } from "./path";
import { spanStyle } from "./style";
import { chartSpanFont } from "./measure";
import { useHoverMessage, useClickToSelect, type OnSelect } from "./pointer";
import { useDragToScroll, useEditorRoom, useScrollIntoSight, type Sight } from "./scroll";
import { usePinchZoom, useWheelZoom, useZoom, type Zoom } from "./zoom";

/** Margin around the chart, in chart units. */
const PAD = 24;
/** The distance in px from a chart node to its diagnostic's message. */
const MESSAGE_GAP = 12;

type Props = {
  chart: ChartLayout;
  /** The statement outlined as selected, and the owner outlined from a Python line. */
  selectedId?: NodeId | null;
  /**
   * The page's count of selections (`useEditor`): at each, the canvas scrolls the selected
   * block's chart node into sight.
   */
  selections: number;
  hoveredId?: NodeId | null;
  onSelect?: OnSelect;
  /** The cases an Input chart node's menu lists, and what choosing one does; absent while read-only. */
  cases?: {
    labels: string[];
    choose: (index: number) => void;
  };
  /** The run drawn on the chart. */
  path?: Path;
  /** The current chart node is where the run failed: it is outlined in the error color. */
  failed?: boolean;
  /** The editor anchored to the selected chart node; absent while nothing is edited. */
  editor?: ReactNode;
  /** What sits on an edge that carries a place (the `+` connector); absent while read-only. */
  connector?: (edge: ChartEdge & { place: NonNullable<ChartEdge["place"]> }) => ReactNode;
  /** Dragging a chart node onto a connector; absent while read-only. */
  moves?: Moves;
  /** Statements with a diagnostic to mark with a red dot, and what hovering one shows. */
  flags?: { owners: ReadonlySet<NodeId>; message: (owner: NodeId) => ReactNode };
} & Frame;

/** What the canvas puts around the chart. */
type Frame = {
  /** What floats over the chart's top right: the run bar. */
  overlay: ReactNode;
  /**
   * The least height in px that the chart keeps free above it for the overlay, which the overlay
   * may pass while it grows; a scroll carries the chart under it.
   */
  overlayRoom: number;
  /** What the bar below the chart holds at its left: the path bar. */
  bar: ReactNode;
};

/** The overlay's distance from the chart area's top and right edges, in px. */
const OVERLAY_INSET = { top: 8, right: 16 } as const;

/**
 * The chart's area, with the overlay over its top right, and below it the bar of `bar` and the
 * zoom. The block editor stays inside the area, above the bar. Without a chart yet, as while the
 * fonts load, the frame holds the overlay and the bar alone.
 */
export function ChartFrame(
  props: Pick<Frame, "overlay" | "bar"> & {
    zoom?: Zoom;
    areaRef?: RefObject<HTMLDivElement | null>;
    overlayRef?: RefObject<HTMLDivElement | null>;
    children?: ReactNode;
  },
) {
  const { overlay, bar, zoom, areaRef, overlayRef, children } = props;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={areaRef} className="relative min-h-0 flex-1 bg-muted" data-chart-area>
        {children}
        <div ref={overlayRef} className="absolute z-10" style={OVERLAY_INSET}>
          {overlay}
        </div>
      </div>
      <div className="flex h-11 shrink-0 items-center gap-2 border-t bg-muted/40 px-3">
        {bar}
        {zoom && <ZoomControls zoom={zoom} />}
      </div>
    </div>
  );
}

/** A chart node's figure; a junction is a dot where it joins edges (`chart.md`, Shapes, Edges). */
function NodeShape({ node, joins }: { node: PlacedNode; joins: boolean }) {
  const { x, y, w, h } = node;
  switch (node.shape) {
    case "junction":
      return joins ? (
        <circle cx={x} cy={y} r={3.5} className="fill-chart-line" data-junction />
      ) : null;
    case "diamond":
      return (
        <polygon
          points={`${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}`}
          data-shape
        />
      );
    case "terminal":
      return <rect x={x} y={y} width={w} height={h} rx={h / 2} data-shape />;
    case "input":
      return <rect x={x} y={y} width={w} height={h} rx={6} data-shape />;
    case "box":
      return <rect x={x} y={y} width={w} height={h} rx={8} data-shape />;
  }
}

/**
 * A transparent box over a diamond's row, from the diamond to its condition, so that a click
 * between them selects the block as a click on either does.
 */
function RowHitArea({ node }: { node: PlacedNode }) {
  const { x, y, w, h } = toRowBox(node);
  return <rect x={x} y={y} width={w} height={h} fill="transparent" />;
}

type Look = {
  flagged: boolean;
  outline: "selected" | "hovered" | null;
  taken: boolean;
  current: "running" | "error" | null;
  mark: boolean | undefined;
  /** The ✓ or ✗ of each comparison of a diamond's condition, by the comparison's node id. */
  comparisons: Record<NodeId, boolean> | undefined;
  breakpoint: boolean;
  /** Two or more edges reach the junction. */
  joins: boolean;
};

/** A mark's icon of `size` px, centered on a point. */
function CenteredMarkIcon({ x, y, size, mark }: Point & { size: number; mark: boolean }) {
  return (
    <MarkIcon
      mark={mark}
      label={null}
      x={x - size / 2}
      y={y - size / 2}
      size={size}
      strokeWidth={3}
    />
  );
}

/** A diamond's ✓ or ✗, inside the diamond, without a circle (`run.md`, Path and marks). */
function Mark({ node, mark }: { node: PlacedNode; mark: boolean }) {
  return (
    <g className={mark ? "text-taken" : "text-destructive"} data-testid="mark">
      <CenteredMarkIcon x={node.x + node.w / 2} y={node.y + node.h / 2} size={12} mark={mark} />
    </g>
  );
}

/**
 * A comparison's circled ✓ or ✗, in the marks' column right of the condition, on the
 * comparison's line (`run.md`, Path and marks, A comparison's mark).
 */
function ComparisonMark({ node, dy, mark }: { node: PlacedNode; dy: number; mark: boolean }) {
  const { x: cx, y: cy } = toMarkCenter(node, dy);
  return (
    <g className={mark ? "text-taken" : "text-destructive"} data-testid="comparison-mark">
      <circle cx={cx} cy={cy} r={8} className="fill-background stroke-current" />
      <CenteredMarkIcon x={cx} y={cy} size={10} mark={mark} />
    </g>
  );
}

/** Each comparison on a line of a chart node's condition, with the `dy` of its line. */
function toComparisonLines(node: PlacedNode): Map<NodeId, number> {
  const lines = new Map<NodeId, number>();
  for (const span of node.spans) if (span.comparison) lines.set(span.comparison, span.dy);
  return lines;
}

/**
 * Whether a span is on the line of a comparison that the run never checked: its diamond has its
 * mark and the comparison has none.
 */
function isUnchecked(span: PlacedSpan, look: Look): boolean {
  return (
    span.comparison !== undefined &&
    look.mark !== undefined &&
    look.comparisons?.[span.comparison] === undefined
  );
}

/**
 * The breakpoint: a dot at the chart node's left, and its word above the chart node's top left
 * corner, or above a diamond's condition, clear of the edge that comes into the diamond.
 */
function Breakpoint({ node }: { node: PlacedNode }) {
  const box = toRowBox(node);
  const textLeft = Math.min(...node.spans.map((span) => node.x + span.dx));
  return (
    <g data-testid="breakpoint">
      <circle cx={node.x - 9} cy={node.y + node.h / 2} r={5} className="fill-destructive" />
      <text
        x={node.shape === "diamond" ? textLeft : node.x - 14}
        y={box.y - 4}
        textAnchor="start"
        dominantBaseline="auto"
        className="fill-muted-foreground text-[11px]"
      >
        {t("chart.breakpoint")}
      </text>
    </g>
  );
}

function NodeView({ node, look, draggable }: { node: PlacedNode; look: Look; draggable: boolean }) {
  const { outline, taken, current } = look;
  const { setRef, listeners } = useNodeDrag(node, draggable);
  const comparisonLines = toComparisonLines(node);
  return (
    <g
      ref={setRef}
      {...listeners}
      data-chart-node={node.id}
      data-block={node.block ?? undefined}
      data-part={node.part}
      data-selected={outline === "selected" || undefined}
      data-current={current ?? undefined}
      className={cn(
        "[&_[data-shape]]:fill-background [&_[data-shape]]:stroke-1",
        "[&_[data-shape]]:stroke-chart-line",
        node.block !== null && "cursor-pointer",
        // A long press drags the chart node, so it selects no text and opens no callout.
        draggable && "select-none [-webkit-touch-callout:none]",
        outline === "selected" && "[&_[data-shape]]:stroke-selection [&_[data-shape]]:stroke-[2.5]",
        outline === "hovered" &&
          "[&_[data-shape]]:stroke-selection [&_[data-shape]]:stroke-[1.5] [&_[data-shape]]:[stroke-dasharray:4_3]",
        taken &&
          "[&_[data-shape]]:stroke-taken [&_[data-shape]]:stroke-[1.5] [&_[data-junction]]:fill-taken",
        current === "running" && "[&_[data-shape]]:stroke-selection [&_[data-shape]]:stroke-2",
        current === "error" && "[&_[data-shape]]:stroke-destructive [&_[data-shape]]:stroke-2",
      )}
    >
      {node.title !== undefined && <title>{node.title}</title>}
      {node.shape === "diamond" && <RowHitArea node={node} />}
      <NodeShape node={node} joins={look.joins} />
      {node.spans.length > 0 && (
        // `font-mono` holds the feature settings that each span inherits; each span sets its own font.
        <text
          y={node.y + node.h / 2}
          dominantBaseline="central"
          className="keep-spaces fill-current font-mono text-foreground"
        >
          {node.spans.map((span, i) => (
            <tspan
              // oxlint-disable-next-line react/no-array-index-key -- spans are positional
              key={i}
              x={node.x + span.dx}
              y={node.y + node.h / 2 + span.dy}
              data-block-slot={span.slot}
              className={cn(
                "fill-current",
                isUnchecked(span, look) ? "text-muted-foreground" : spanStyle(span).colorClass,
              )}
              style={chartSpanFont(span)}
            >
              {span.text}
            </tspan>
          ))}
        </text>
      )}
      {node.part === "input" && (
        <ChevronDownIcon
          x={node.x + node.w - 16}
          y={node.y + node.h / 2 - 6}
          size={12}
          className="text-muted-foreground"
          aria-hidden
        />
      )}
      {look.mark !== undefined && <Mark node={node} mark={look.mark} />}
      {[...comparisonLines].map(([comparison, dy]) => {
        const mark = look.comparisons?.[comparison];
        return (
          mark !== undefined && <ComparisonMark key={comparison} node={node} dy={dy} mark={mark} />
        );
      })}
      {look.flagged && (
        <circle
          cx={node.x + node.w - 4}
          cy={node.y + 4}
          r={5}
          className="fill-destructive stroke-background stroke-2"
          data-testid="red-dot"
        />
      )}
      {look.breakpoint && <Breakpoint node={node} />}
    </g>
  );
}

/** Clicking an Input chart node lists the problem's cases; choosing one sets every Input chart node. */
function InputMenu(props: { label: string; cases: NonNullable<Props["cases"]> }) {
  const { label, cases } = props;
  return (
    <div className="relative size-full">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button
              type="button"
              aria-label={label}
              className="size-full cursor-pointer rounded-md"
              data-testid="input-chart-node"
            />
          }
        />
        <DropdownMenuContent>
          {cases.labels.map((text, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- a case is its index in the tests
            <DropdownMenuItem key={index} className="font-mono" onClick={() => cases.choose(index)}>
              <span className="keep-spaces">{text}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** A `Yes` / `No` label where the layout puts it (`chart.md`, Shapes, Edges). */
function EdgeLabel({ edge }: { edge: ChartEdge }) {
  const at = edge.labelAt;
  if (!edge.label || !at) return null;
  return (
    <text
      x={at.x}
      y={at.y}
      textAnchor={at.align}
      dominantBaseline="central"
      className="fill-muted-foreground text-[11px]"
    >
      {t(edge.label === "yes" ? "chart.yes" : "chart.no")}
    </text>
  );
}

function EdgeView({ edge, taken }: { edge: ChartEdge; taken: boolean }) {
  return (
    <>
      <polyline
        points={edge.points.map((p) => `${p.x},${p.y}`).join(" ")}
        fill="none"
        markerEnd={
          edge.arrow ? (taken ? "url(#chart-arrow-taken)" : "url(#chart-arrow)") : undefined
        }
        className={taken ? "stroke-taken" : "stroke-chart-line"}
        strokeWidth={taken ? 2 : 1}
      />
      <EdgeLabel edge={edge} />
    </>
  );
}

/** The arrowheads of the edges: one for an edge the run hasn't taken, one for a taken edge. */
function Arrowheads() {
  return (
    <defs>
      <marker
        id="chart-arrow"
        viewBox="0 0 10 10"
        refX="10"
        refY="5"
        markerWidth={ARROW}
        markerHeight={ARROW}
        markerUnits="userSpaceOnUse"
        orient="auto-start-reverse"
      >
        <path d="M 0 0 L 10 5 L 0 10 z" className="fill-chart-line" />
      </marker>
      <marker
        id="chart-arrow-taken"
        viewBox="0 0 10 10"
        refX="10"
        refY="5"
        markerWidth={ARROW + 2}
        markerHeight={ARROW + 2}
        markerUnits="userSpaceOnUse"
        orient="auto-start-reverse"
      >
        <path d="M 0 0 L 10 5 L 0 10 z" className="fill-taken" />
      </marker>
    </defs>
  );
}

/**
 * A flagged chart node's diagnostic message beside it, held open while the pointer is over it. It
 * is drawn into `canvas`, the element that scrolls the chart, so the block editor and the run bar
 * stay above it and the wheel over it scrolls or zooms the chart.
 */
function HoverMessage(props: {
  node: PlacedNode;
  owner: NodeId;
  hover: (owner: NodeId | null) => void;
  canvas: RefObject<HTMLDivElement | null>;
  /** The margin in px at the canvas's top kept for the run bar, which would cover the message. */
  inset: number;
  children: ReactNode;
}) {
  const { node, owner, hover, canvas, inset, children } = props;
  const box = toRowBox(node);
  // The chart node's box, which the message is placed beside; it is no control of its own.
  const [anchor, setAnchor] = useState<Element | null>(null);
  return (
    <div
      ref={setAnchor}
      className="absolute"
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
    >
      {/* A preview for a mouse or a pen, which the hover alone opens and closes, so no press and
          no key closes it, and Esc still reaches the page. */}
      <PreviewCard.Root
        open
        onOpenChange={(_open, details) => {
          details.cancel();
          details.allowPropagation();
        }}
      >
        <PreviewCard.Portal container={canvas}>
          {/* On the chart node's right, or on its left where the right lacks room, or else below
              it or above it, and moved along that side only as far as it must to stay inside the
              canvas, which clips it, and below the run bar; outside the layer that the zoom
              scales. */}
          <PreviewCard.Positioner
            anchor={anchor}
            side="right"
            align="start"
            sideOffset={MESSAGE_GAP}
            collisionPadding={{
              top: inset + EDITOR_GAP,
              right: EDITOR_GAP,
              bottom: EDITOR_GAP,
              left: EDITOR_GAP,
            }}
            collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "end" }}
          >
            <PreviewCard.Popup
              className="max-h-(--available-height) w-72 overflow-y-auto rounded-lg border bg-background p-2 shadow-md"
              data-testid="diagnostic-message"
              onPointerEnter={(event) => {
                if (isHovering(event)) hover(owner);
              }}
              onPointerLeave={(event) => {
                if (isHovering(event)) hover(null);
              }}
            >
              {children}
            </PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>
    </div>
  );
}

/**
 * The connector of every edge that carries a place, closed to a drop it doesn't accept, marked
 * when it would refuse the drop, with a refused drop's reason beside its connector.
 */
function Connectors(props: {
  edges: readonly ChartEdge[];
  connector: NonNullable<Props["connector"]>;
  moves: Moves | undefined;
  drag: DragState;
}) {
  const { edges, connector, moves, drag } = props;
  const { dragged, refusal } = drag;
  return edges.map((edge) => {
    const { place } = edge;
    if (!place) return null;
    const closed = dragged !== null && moves !== undefined && !moves.accepts(dragged, place);
    const refuses =
      !closed && dragged !== null && moves !== undefined && moves.refuses(dragged, place);
    return (
      <div
        key={edge.id}
        className="pointer-events-auto absolute"
        style={{ left: edge.anchor.x, top: edge.anchor.y }}
      >
        <DropZone edge={edge} disabled={closed} refuses={refuses}>
          {connector({ ...edge, place })}
        </DropZone>
        {refusal?.edge === edge.id && (
          <div
            role="status"
            data-testid="drop-refused"
            className="absolute top-3 left-3 w-56 rounded-md border border-destructive/60 bg-background px-2 py-1 text-sm text-destructive shadow-sm"
          >
            {refusal.text}
          </div>
        )}
      </div>
    );
  });
}

/** The menu of cases over each Input chart node. */
function InputMenus(props: { nodes: readonly PlacedNode[]; cases: NonNullable<Props["cases"]> }) {
  const { nodes, cases } = props;
  return nodes
    .filter((node) => node.part === "input")
    .map((node) => (
      <div
        key={toNodeKey(node)}
        className="pointer-events-auto absolute"
        style={{ left: node.x, top: node.y, width: node.w, height: node.h }}
      >
        <InputMenu label={node.text} cases={cases} />
      </div>
    ));
}

/** `−`, the current scale, and `+`, at the right of the bar below the chart. */
function ZoomControls({ zoom }: { zoom: Zoom }) {
  return (
    <div className="ml-auto flex gap-1" data-testid="zoom">
      <Button variant="ghost" size="icon-sm" aria-label={t("chart.zoomOut")} onClick={zoom.zoomOut}>
        <MinusIcon aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t("chart.zoomReset.label")}
        onClick={zoom.reset}
      >
        {t("chart.zoomReset.text", { n: Math.round(zoom.placement.scale * 100) })}
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label={t("chart.zoomIn")} onClick={zoom.zoomIn}>
        <PlusIcon aria-hidden />
      </Button>
    </div>
  );
}

export function Chart(props: Props) {
  const {
    chart,
    selectedId = null,
    selections,
    hoveredId = null,
    onSelect,
    cases,
    path,
    failed = false,
    connector,
    editor,
    moves,
    flags,
    overlay,
    overlayRoom,
    bar,
  } = props;
  const selected = selectedId ? findBlockNode(chart.nodes, selectedId) : undefined;
  const edited = editor ? selected : undefined;
  // The editor stands right of the chart node's row, a diamond's condition included.
  const editedBox = edited && toRowBox(edited);
  const area = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const canvasWidth = useElementSize(scroller).width;
  const overlayRef = useRef<HTMLDivElement>(null);
  // The margin above the chart: the overlay's room, or its height while it grows past it.
  const overlayHeight = useElementSize(overlayRef).height;
  const top = OVERLAY_INSET.top + Math.max(overlayRoom, overlayHeight);
  // The chart's size in chart units, with its margin.
  const paddedSize = { width: chart.width + 2 * PAD, height: chart.height + 2 * PAD };
  // The chart is centered, and the canvas grows on its right while the editor needs the room.
  const zoom = useZoom(scroller, (scale) => ({
    scale,
    left: Math.max(0, (canvasWidth - paddedSize.width * scale) / 2),
    top,
  }));
  const { scale, left: offset } = zoom.placement;
  const width = paddedSize.width * scale;
  const height = paddedSize.height * scale;
  useWheelZoom(area, scroller, zoom.zoomAbout);
  usePinchZoom(area, scroller, zoom.zoomAbout);
  // Where a chart node stands in the content: sideways from its left edge to its right edge, or
  // to the open editor's, each as far from the canvas's edge as the editor keeps from it.
  const toSight = (node: PlacedNode, editorOpen: boolean): Sight => {
    const box = toRowBox(node);
    const left = offset + (PAD + box.x) * scale;
    const right = offset + (PAD + box.x + box.w) * scale;
    const y = top + (PAD + box.y) * scale;
    return {
      x: {
        start: left - EDITOR_GAP,
        end: (editorOpen ? right + editorWidthPx() + EDITOR_GAP : right) + EDITOR_GAP,
      },
      y: { start: y, end: y + box.h * scale },
    };
  };
  const editorRoom = useEditorRoom(scroller, {
    canvasWidth,
    contentWidth: offset + width,
    edited: edited ? toSight(edited, true).x : null,
  });
  useClickToSelect(svg, onSelect);
  const current = path?.current ?? null;
  const currentNode = chart.nodes.find((node) => node.id === current);
  // The room above and below a chart node scrolled into sight, at the chart's scale.
  const sightView = { inset: top, room: ROW * scale };
  // Until the canvas is measured, the chart's place in it is unknown, so nothing scrolls; a chart
  // drawn anew, as when build mode follows solution mode, then shows the selection.
  const measured = canvasWidth > 0;
  useScrollIntoSight(scroller, measured ? selections : null, {
    ...sightView,
    sight: selected ? toSight(selected, edited !== undefined) : null,
  });
  useScrollIntoSight(scroller, measured && path ? path.step : null, {
    ...sightView,
    sight: currentNode ? toSight(currentNode, false) : null,
  });
  useDragToScroll(scroller, content, svg, controls);
  const { messageOwner, hover } = useHoverMessage(svg, flags?.owners);
  const messageNode = messageOwner === null ? undefined : findBlockNode(chart.nodes, messageOwner);

  // The chart node that carries each flagged statement's dot.
  const flaggedNodes = useMemo(
    () =>
      new Set(
        [...(flags?.owners ?? [])].flatMap((owner) => findBlockNode(chart.nodes, owner)?.id ?? []),
      ),
    [flags, chart],
  );

  const joins = useMemo(() => toJoins(chart), [chart]);

  const look = (node: PlacedNode): Look => ({
    flagged: flaggedNodes.has(node.id),
    outline:
      node.block === null
        ? null
        : node.block === selectedId
          ? "selected"
          : node.block === hoveredId
            ? "hovered"
            : null,
    taken: path?.takenNodes.has(node.id) ?? false,
    current: node.id === current ? (failed ? "error" : "running") : null,
    mark: path?.marks.get(node.id),
    comparisons: path?.comparisons.get(node.id),
    breakpoint: path?.breakpoint === node.id,
    joins: joins.has(node.id),
  });

  return (
    <ChartDrag moves={moves} edges={chart.edges}>
      {(drag) => (
        <ChartFrame overlay={overlay} bar={bar} zoom={zoom} areaRef={area} overlayRef={overlayRef}>
          <div
            ref={scroller}
            className="absolute inset-0 touch-pan-x touch-pan-y overflow-auto [scrollbar-gutter:stable]"
            // What the browser scrolls into view, such as a focused connector, stops below the
            // margin, clear of the run bar. A pinch zooms the chart rather than the page
            // (`usePinchZoom()`).
            style={{ scrollPaddingTop: top }}
            data-testid="chart-scroll"
          >
            {/* The content fills the canvas, so every press inside it outside the scroll bars lands
                on the content (`useDragToScroll()`). */}
            <div
              ref={content}
              className="min-h-full min-w-full"
              style={{ width: offset + width + editorRoom, height: top + height }}
            >
              <div
                className="relative"
                style={{ marginLeft: offset, marginTop: top, width, height }}
              >
                <svg
                  ref={svg}
                  width={width}
                  height={height}
                  viewBox={`${-PAD} ${-PAD} ${paddedSize.width} ${paddedSize.height}`}
                  aria-label={t("chart.label")}
                  role="img"
                  data-testid="chart"
                >
                  <Arrowheads />
                  {chart.edges.map((edge) => (
                    <EdgeView
                      key={edge.id}
                      edge={edge}
                      taken={path?.takenEdges.has(edge.id) ?? false}
                    />
                  ))}
                  {chart.nodes.map((node) => (
                    <NodeView
                      key={toNodeKey(node)}
                      node={node}
                      look={look(node)}
                      draggable={moves !== undefined}
                    />
                  ))}
                </svg>
                {(cases || connector || edited || messageNode) && (
                  <div
                    ref={controls}
                    className="pointer-events-none absolute top-0 left-0 origin-top-left"
                    style={{ transform: `scale(${scale}) translate(${PAD}px, ${PAD}px)` }}
                  >
                    {messageNode && flags && messageOwner !== null && (
                      <HoverMessage
                        node={messageNode}
                        owner={messageOwner}
                        hover={hover}
                        canvas={scroller}
                        inset={top}
                      >
                        {flags.message(messageOwner)}
                      </HoverMessage>
                    )}
                    {editedBox && (
                      <div
                        className="absolute"
                        style={{
                          left: editedBox.x,
                          top: editedBox.y,
                          width: editedBox.w,
                          height: editedBox.h,
                        }}
                        data-testid="editor-anchor"
                      >
                        {editor}
                      </div>
                    )}
                    {connector && (
                      <Connectors
                        edges={chart.edges}
                        connector={connector}
                        moves={moves}
                        drag={drag}
                      />
                    )}
                    {cases && <InputMenus nodes={chart.nodes} cases={cases} />}
                  </div>
                )}
              </div>
            </div>
          </div>
          {/* The part of the canvas in sight, below the margin kept for the run bar, within which
              the block editor stays (`editor.md`, Block editor). */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0"
            style={{ top }}
            data-chart-sight
          />
        </ChartFrame>
      )}
    </ChartDrag>
  );
}
