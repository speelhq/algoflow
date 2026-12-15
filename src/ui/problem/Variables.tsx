// `Variables` in the `Result` tab (`pages.md`, Result tab): the variables of the shown frame, one
// row each, a loop's variable only while the run is inside its loop. Each row writes its variable
// as an assignment on one line, cut at the panel's edge before its value's closing mark, which
// stays (`pages.md`, Values on one line). The row of a list or a dict starts with a toggle that
// opens its items under it, one line each, and an item that holds items opens the same way. Each
// step lights, for 300 ms, the text of the lines that show the places it read or wrote (`views.md`,
// Highlight).
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { useLayoutEffect, useMemo, useRef } from "react";
import { t } from "@/i18n/t";
import { cn } from "@/lib/utils";
import { useEditor } from "@/store/editor";
import { useRun } from "@/store/run";
import { Spans } from "@/ui/editor/Spans";
import { toTouches, variableLines } from "./variableLines";

/** The indent of each opened row around a line, in px. */
const INDENT = 16;

/**
 * A step's highlight (`views.md`, Highlight), which the list runs on `--highlight` (`theme.css`):
 * 300 ms, held for 200 ms and then faded out.
 */
const HIGHLIGHT: Keyframe[] = [
  { "--highlight": 1 },
  { "--highlight": 1, offset: 0.67 },
  { "--highlight": 0 },
];

export function Variables() {
  const state = useRun((s) => s.state);
  const frame = useRun((s) => s.frame);
  const outside = useRun((s) => s.loopVarsOutside);
  const step = useRun((s) => s.step);
  const events = useRun((s) => s.stepEvents);
  const openLines = useEditor((s) => s.openLines);
  const toggleLine = useEditor((s) => s.toggleLine);
  const shown = state?.frames[frame];
  const list = useRef<HTMLUListElement>(null);
  // Each step runs the list's highlight anew, and nothing else does, so a line that opens or closes
  // during the step doesn't light anew. A newer run of it overrides an older one still running.
  useLayoutEffect(() => {
    list.current?.animate(HIGHLIGHT, { duration: 300, id: "highlight" });
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- runs for each step, unread
  }, [step]);
  const lines = useMemo(() => {
    if (!state || !shown) return [];
    const vars = new Map([...shown.vars].filter(([name]) => !outside.has(name)));
    return variableLines(vars, state.heap, shown.routine, openLines, toTouches(events));
  }, [state, shown, outside, openLines, events]);
  if (!shown) return null;
  return (
    <section>
      <h3 className="mb-1 text-xs tracking-wide text-muted-foreground uppercase">
        {t("result.variables")}
      </h3>
      <ul ref={list} className="-mx-2 font-mono text-sm" data-testid="variables">
        {lines.map((line) => (
          <li
            key={line.path}
            className={cn("flex items-center", line.depth === 0 ? "h-8" : "h-[26px]")}
            style={{ paddingLeft: line.depth * INDENT }}
            data-testid={line.depth === 0 ? "variable-row" : "item-line"}
            data-highlight={line.highlight ?? undefined}
          >
            {line.opens ? (
              <button
                type="button"
                className="flex h-full w-7 flex-none items-center justify-center text-muted-foreground"
                aria-expanded={line.open}
                aria-label={t("result.items.label", { name: line.location })}
                onClick={() => toggleLine(line.path)}
              >
                {line.open ? (
                  <ChevronDownIcon className="size-4" aria-hidden />
                ) : (
                  <ChevronRightIcon className="size-4" aria-hidden />
                )}
              </button>
            ) : (
              <span className="w-7 flex-none" aria-hidden />
            )}
            <span className="min-w-0 flex-1 text-nowrap keep-spaces">
              {/* The line's text, from its label to its closing mark, which the step's highlight
                  lights alone (`pages.md`, Result tab). Its padding widens the highlight past the
                  text, and its margin keeps the text in place. An inline element, so the width
                  below still measures against the whole line. */}
              <span className="relative isolate -mx-1 px-1 py-0.5">
                {line.highlight && (
                  <span
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute inset-0 -z-10 rounded opacity-(--highlight)",
                      line.highlight === "read" ? "bg-read/12" : "bg-write/12",
                    )}
                    data-testid="highlight"
                  />
                )}
                {/* At most a whole number of characters wide, each 1ch in the mono typeface, leaving
                  1ch for the closing mark, so a cut line's `…` meets the mark. The 1px, less than a
                  character, holds the last one, because the browser can round 1ch below a
                  character's width. A browser without CSS `round()` leaves 1ch for the mark alone,
                  so its `…` can stand apart from the mark. */}
                <span className="inline-block max-w-[calc(100%_-_1ch)] overflow-hidden text-ellipsis align-top supports-[width:round(1px,1px)]:max-w-[calc(round(down,100%_-_1ch,1ch)_+_1px)]">
                  {line.label !== null && (
                    <span className="text-muted-foreground">{line.label}</span>
                  )}
                  <Spans spans={line.spans} />
                </span>
                {line.close}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
