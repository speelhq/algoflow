// The touch ways that stand in for hover (`pages.md`, Touch): a long press, and the tip that
// shows on hover with a mouse and on a long press by touch.
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/primitives/tooltip";

/** A touch held this long without moving is a long press, as iPadOS recognizes one by default. */
export const LONG_PRESS_MS = 500;

/** How far in px a touch may move and still be held, as dnd-kit's touch sensor allows. */
export const LONG_PRESS_TOLERANCE_PX = 5;

/**
 * A tip's distance in px from a button of 32 px. The button's press area reaches 6 px past it
 * (`pages.md`, Buttons), and the tip's arrow reaches 5 px from the tip toward it, so the arrow ends
 * 1 px past the press area. A shown tip takes the presses on it, so over the press area it would
 * keep them from its own button.
 */
export const BUTTON_TIP_OFFSET = 12;

/** Whether a pointer event comes from a pointer that hovers: a mouse or a pen, never a touch. */
export const isHovering = (event: Pick<PointerEvent, "pointerType">): boolean =>
  event.pointerType !== "touch";

/** How long a tip stays after the finger that pressed for it lifts. */
const SHOWN_AFTER_LIFT_MS = 1500;

type Press = { id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> };

/**
 * A tip on the `trigger` element: hovering it with a mouse shows `content`, and so does a long
 * press while `longPress` is true. Without `content`, as on a run bar button that can act and
 * shows its name, the trigger shows no tip. Lifting the finger after a long press presses nothing, so the
 * trigger's click and its menu stay shut.
 */
export function Tip(props: {
  content: string | undefined;
  side: "top" | "right" | "bottom" | "left";
  /** The tip's distance in px from the trigger. */
  sideOffset: number;
  longPress: boolean;
  trigger: ReactElement;
  children?: ReactNode;
}) {
  const { content, side, sideOffset, longPress, trigger, children } = props;
  const [open, setOpen] = useState(false);
  const press = useRef<Press | null>(null);
  // The long press has shown the tip, so its lift presses nothing.
  const held = useRef(false);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (press.current) clearTimeout(press.current.timer);
      if (hide.current) clearTimeout(hide.current);
    },
    [],
  );

  // A tip still open when the finger lifts, after a long press or a tap during one's tip, goes.
  const release = () => {
    if (!press.current) return;
    clearTimeout(press.current.timer);
    press.current = null;
    if (held.current || open) hide.current = setTimeout(() => setOpen(false), SHOWN_AFTER_LIFT_MS);
  };

  return (
    <Tooltip
      disabled={content === undefined}
      open={open}
      onOpenChange={(next, details) => {
        // While a finger holds the tip, the trigger's own press would close it.
        if (!next && press.current) return;
        // The name shows on hover and on a long press, not on keyboard focus (`pages.md`, Touch).
        if (next && details.reason === "trigger-focus") return;
        // Esc closes the tip and still reaches the page, which acts as the keyboard table states
        // (`pages.md`, Keyboard), so a tip such as `Stop (Esc)` never takes the key it names.
        if (details.reason === "escape-key") {
          details.cancel();
          details.allowPropagation();
        }
        setOpen(next);
      }}
    >
      <TooltipTrigger
        render={trigger}
        className="select-none [-webkit-touch-callout:none]"
        onPointerDown={(event) => {
          if (isHovering(event) || !longPress || content === undefined) return;
          if (hide.current) clearTimeout(hide.current);
          held.current = false;
          const { pointerId: id, clientX: x, clientY: y } = event;
          const timer = setTimeout(() => {
            held.current = true;
            setOpen(true);
          }, LONG_PRESS_MS);
          press.current = { id, x, y, timer };
        }}
        onPointerMove={(event) => {
          const start = press.current;
          if (!start || event.pointerId !== start.id || held.current) return;
          const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y);
          if (moved > LONG_PRESS_TOLERANCE_PX) release();
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onContextMenu={(event) => {
          // A touch held on the trigger opens the browser's menu in some browsers.
          if (press.current) event.preventDefault();
        }}
        onTouchEnd={(event) => {
          // Keeps the lift from sending the mouse events and the click that would press the trigger.
          if (held.current) event.preventDefault();
        }}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side={side} sideOffset={sideOffset}>
        {content}
      </TooltipContent>
    </Tooltip>
  );
}
