// Dragging a chart node onto a connector: the chart nodes of statements are draggable, the connectors are
// drop targets, and the page decides whether a drop applies (`onMove` returns the reason a
// drop is refused). A refused drop shows its reason beside the connector for a moment. A mouse or
// a pen starts a drag once it moves more than `DRAG_DISTANCE_PX`, and a touch after a long press
// (`chart.md`, Dragging).
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Collision,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useEffect, useState, type ReactNode } from "react";
import type { NodeId, Place } from "@/lang/types";
import { cn } from "@/lib/utils";
import { isHovering, LONG_PRESS_MS, LONG_PRESS_TOLERANCE_PX } from "@/ui/app/touch";
import type { ChartEdge, PlacedNode } from "./layout";
import { spanStyle } from "./style";
import { chartSpanFont } from "./measure";
import type { NotationSpan } from "./text";

export type Moves = {
  /** Moves `owner` to `place`; the reason it is refused, or null when it applied. */
  onMove: (owner: NodeId, place: Place) => string | null;
  /** False for a place inside the dragged statement, which accepts no drop. */
  accepts: (owner: NodeId, place: Place) => boolean;
  /** True for a place where the move would break a placement rule, so `onMove` refuses it. */
  refuses: (owner: NodeId, place: Place) => boolean;
};

/**
 * How near the pointer a connector takes a drop, in pixels of the screen (`chart.md`, Dragging).
 */
export const DROP_REACH_PX = 28;

/** The dragged chart node: its owner, and its text, which its ghost draws. */
type Dragged = { owner: NodeId; spans: NotationSpan[] };
type Refusal = { edge: string; text: string };
/** The owner being dragged, and the refused drop whose reason shows beside its connector. */
export type DragState = { dragged: NodeId | null; refusal: Refusal | null };

/** The listeners that make a chart node draggable, and the ref they need; inert when disabled. */
export function useNodeDrag(node: PlacedNode, enabled: boolean) {
  const { setNodeRef, listeners } = useDraggable({
    id: node.id,
    data: { owner: node.block, spans: node.spans },
    // Only a statement's chart node moves: a function chart's `Start` has a block, but stays.
    disabled: !enabled || node.block === null || node.shape === "terminal",
  });
  return {
    setRef: (element: SVGGElement | null) => setNodeRef(element as unknown as HTMLElement | null),
    listeners: enabled ? listeners : undefined,
  };
}

/**
 * A connector as a drop target: a circle centered on the edge's anchor, where the `+` is drawn
 * (the box of the `+` and its label is not), accepting nothing while `disabled`. It shows a ring
 * while it takes the drop, and none when it would refuse it (`chart.md`, Dragging).
 */
export function DropZone(props: {
  edge: ChartEdge;
  disabled: boolean;
  refuses: boolean;
  children: ReactNode;
}) {
  const { edge, disabled, refuses, children } = props;
  const { setNodeRef, isOver } = useDroppable({
    id: edge.id,
    data: { place: edge.place, refuses },
    disabled,
  });
  return (
    <>
      <div
        ref={setNodeRef}
        aria-hidden
        data-testid="drop-zone"
        data-place={edge.place && `${edge.place.parent}/${edge.place.slot}/${edge.place.index}`}
        data-over={isOver && !refuses ? "" : undefined}
        className={cn(
          "pointer-events-none absolute -top-3 -left-3 size-6 rounded-full",
          isOver && !refuses && "ring-2 ring-selection",
        )}
      />
      {children}
    </>
  );
}

/**
 * The connector that takes the drop: the nearest within `DROP_REACH_PX` of the pointer that
 * accepts it, else the nearest within that reach that refuses it, whose release shows the reason
 * (`chart.md`, Dragging).
 */
export const nearestConnector: CollisionDetection = (args) => {
  const { droppableContainers, droppableRects, pointerCoordinates } = args;
  if (!pointerCoordinates) return [];
  let best: { collision: Collision; refuses: boolean; distance: number } | undefined;
  for (const container of droppableContainers) {
    const rect = droppableRects.get(container.id);
    if (!rect) continue;
    const distance = Math.hypot(
      rect.left + rect.width / 2 - pointerCoordinates.x,
      rect.top + rect.height / 2 - pointerCoordinates.y,
    );
    if (distance > DROP_REACH_PX) continue;
    const refuses = (container.data.current as { refuses?: boolean } | undefined)?.refuses === true;
    const better =
      best === undefined ||
      (best.refuses && !refuses) ||
      (best.refuses === refuses && distance < best.distance);
    if (better) {
      const collision = {
        id: container.id,
        data: { droppableContainer: container, value: distance },
      };
      best = { collision, refuses, distance };
    }
  }
  return best ? [best.collision] : [];
};

/**
 * How far in px a press of a mouse or a pen moves before it drags, whether it lifts a chart node's
 * block or scrolls the empty canvas (`useDragToScroll()`); a press that moves less is a click
 * (`chart.md`, Editing on the chart, Dragging).
 */
export const DRAG_DISTANCE_PX = 6;

/** The pointer sensor for a mouse or a pen; a touch is `TouchSensor`'s, which waits for a long press. */
class MouseOrPenSensor extends PointerSensor {
  static activators = PointerSensor.activators.map((activator) => ({
    ...activator,
    handler: (...args: Parameters<typeof activator.handler>) =>
      isHovering(args[0].nativeEvent) && activator.handler(...args),
  }));
}

/**
 * The touch sensor, which starts a drag after a long press. A second finger makes the touch a
 * pinch (`usePinchZoom()`), so it cancels the long press or the drag of the first finger: the
 * sensor ends on a `touchcancel` at the first finger's target, as the browser sends one.
 */
class LongPressSensor extends TouchSensor {
  static setup() {
    const teardown = TouchSensor.setup();
    const handleTouchStart = (event: TouchEvent) => {
      const first = event.touches[0];
      if (event.touches.length > 1 && first) {
        first.target.dispatchEvent(new TouchEvent("touchcancel"));
      }
    };
    window.addEventListener("touchstart", handleTouchStart, { capture: true });
    return () => {
      teardown();
      window.removeEventListener("touchstart", handleTouchStart, { capture: true });
    };
  }
}

const findPlace = (data: unknown): Place | undefined =>
  data && typeof data === "object" && "place" in data ? (data.place as Place) : undefined;

/** The drag context of one chart, with the ghost of the dragged chart node and a refusal's note. */
export function ChartDrag(props: {
  moves: Moves | undefined;
  edges: readonly ChartEdge[];
  children: (state: DragState) => ReactNode;
}) {
  const { moves, edges, children } = props;
  const sensors = useSensors(
    useSensor(MouseOrPenSensor, { activationConstraint: { distance: DRAG_DISTANCE_PX } }),
    useSensor(LongPressSensor, {
      activationConstraint: { delay: LONG_PRESS_MS, tolerance: LONG_PRESS_TOLERANCE_PX },
    }),
  );
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  useEffect(() => {
    if (!refusal) return;
    const timer = setTimeout(() => setRefusal(null), 2500);
    return () => clearTimeout(timer);
  }, [refusal]);

  const start = (event: DragStartEvent) => {
    const data = event.active.data.current as Partial<Dragged> | undefined;
    if (data?.owner) {
      setDragged({ owner: data.owner, spans: data.spans ?? [] });
    }
  };
  const end = (event: DragEndEvent) => {
    const owner = dragged?.owner;
    setDragged(null);
    const place = findPlace(event.over?.data.current);
    if (!owner || !place || !moves || !event.over) return;
    const reason = moves.onMove(owner, place);
    const edge = edges.find((e) => e.id === event.over?.id);
    if (reason && edge) setRefusal({ edge: edge.id, text: reason });
  };

  return (
    <DndContext
      sensors={sensors}
      // The connector nearest the pointer takes the drop, not the one the ghost covers most.
      collisionDetection={nearestConnector}
      onDragStart={start}
      onDragEnd={end}
      onDragCancel={() => setDragged(null)}
    >
      {children({ dragged: dragged?.owner ?? null, refusal })}
      <DragOverlay dropAnimation={null}>
        {dragged && (
          <div
            data-testid="drag-ghost"
            className="rounded-lg border border-chart-line bg-background px-3 py-2 whitespace-pre font-mono text-foreground shadow-md"
          >
            {dragged.spans.map((nodeSpan, i) => (
              <span
                // oxlint-disable-next-line react/no-array-index-key -- spans are positional
                key={i}
                className={spanStyle(nodeSpan).colorClass}
                style={chartSpanFont(nodeSpan)}
              >
                {nodeSpan.text}
              </span>
            ))}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
