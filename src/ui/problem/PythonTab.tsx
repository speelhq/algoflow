// The emitted code of the shown program, the solution while it is shown, with line numbers;
// keywords, strings, numbers, and comments are colored. Hovering a line outlines its owner's chart
// node, hovering a chart node lights its lines, clicking a line selects its block, the selected
// block's lines are highlighted, and while running the current statement's line is too; the tab
// scrolls those lines into view. The read-only solution has no selection.
import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import type { Challenge } from "@/challenges";
import { caseInputs } from "@/challenges/cases";
import { t } from "@/i18n/t";
import { cn } from "@/lib/utils";
import { toFlowGraph } from "@/lang/flow";
import type { NodeId } from "@/lang/types";
import { isStatement } from "@/lang/scope";
import { emit } from "@/python/emit";
import { useEditor } from "@/store/editor";
import { useProgram } from "@/store/program";
import { isRunMode, useMode } from "@/store/mode";
import { useRun } from "@/store/run";
import { download } from "@/ui/app/download";
import { Button } from "@/ui/primitives/button";
import { highlight, type Token } from "@/ui/python/highlight";
import { lineOwners, nodeLines } from "@/ui/python/lines";
import { useShownProgram } from "./useShownProgram";

const COLOR: Record<Token["kind"], string> = {
  keyword: "text-code-keyword",
  string: "text-code-string",
  number: "text-code-number",
  comment: "text-muted-foreground italic",
  text: "",
};

/** The shown file is `main.py` (a program that uses modules adds one file per module). */
const FILE = "main.py";

function copy(code: string): void {
  // `navigator.clipboard` is absent in insecure contexts; a refused write is not worth surfacing.
  void navigator.clipboard?.writeText(code).catch(() => undefined);
}

export function PythonTab({ challenge }: { challenge?: Challenge }) {
  const { program, isSolution } = useShownProgram(challenge);
  const caseIndex = useRun((s) => s.caseIndex);
  const runMode = isRunMode(useMode());
  const running = useProgram((s) => s.program);
  // The block of the current step's chart node, in the shown frame's routine.
  const activeId = useRun((s) => {
    const routine = s.state?.frames[s.frame]?.routine ?? "main";
    return s.activeNode === null
      ? null
      : (toFlowGraph(running, routine).nodes[s.activeNode]?.block ?? null);
  });
  const selectedId = useEditor((s) => s.selectedId);
  const hoveredChartNode = useEditor((s) => (s.hovered?.on === "chartNode" ? s.hovered.id : null));
  const setHovered = useEditor((s) => s.setHovered);
  const select = useEditor((s) => s.select);

  const { code, map } = useMemo(
    () => emit(program, caseInputs(program, caseIndex)),
    [program, caseIndex],
  );
  const lines = useMemo(() => code.replace(/\n$/, "").split("\n").map(highlight), [code]);
  const owners = useMemo(() => lineOwners(map), [map]);
  const selected = useMemo(
    () => nodeLines(map, isSolution ? null : selectedId),
    [map, isSolution, selectedId],
  );
  const active = useMemo(() => nodeLines(map, runMode ? activeId : null), [map, runMode, activeId]);
  const lit = useMemo(() => nodeLines(map, hoveredChartNode), [map, hoveredChartNode]);

  // One delegated listener pair on the list, so the lines stay plain markup.
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const ownerAt = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      const number = Number(target?.closest<HTMLElement>("[data-line]")?.dataset.line);
      return Number.isFinite(number) ? (owners.get(number) ?? null) : null;
    };
    const handleMouseOver = (event: MouseEvent) => {
      const owner = ownerAt(event);
      setHovered(owner === null ? null : { id: owner, on: "line" });
    };
    const handleMouseLeave = () => setHovered(null);
    const handleClick = (event: MouseEvent) => {
      const owner = ownerAt(event);
      // A line selects its statement, which the chart outlines; the editor opens from the chart.
      // A `def` line's owner is its function, which is never selected. The solution is read-only.
      if (owner !== null && !isSolution) {
        select(isStatement(program, owner) ? owner : null, undefined, false);
      }
    };
    element.addEventListener("mouseover", handleMouseOver);
    element.addEventListener("mouseleave", handleMouseLeave);
    element.addEventListener("click", handleClick);
    return () => {
      element.removeEventListener("mouseover", handleMouseOver);
      element.removeEventListener("mouseleave", handleMouseLeave);
      element.removeEventListener("click", handleClick);
      setHovered(null); // the tab may unmount while a line is hovered
    };
  }, [owners, program, isSolution, setHovered, select]);

  // The current line in run mode, else the selected block's lines, scrolled into view by the least
  // distance when that statement or the selection changes and when the tab opens, their first line
  // last so that it shows when they are taller than the tab (`pages.md`, Panel, Python tab).
  const stepping = runMode && active.size > 0;
  const shown = stepping ? active : selected;
  const shownId = stepping ? activeId : selectedId;
  const scrollToShown = useEffectEvent((id: NodeId | null) => {
    if (id === null || shown.size === 0) return;
    for (const number of [Math.max(...shown), Math.min(...shown)]) {
      const line = list.current?.querySelector(`[data-line="${number}"]`);
      line?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  });
  useEffect(() => scrollToShown(shownId), [shownId]);

  return (
    <div className="flex flex-col gap-3" data-testid="python-tab">
      <div className="flex items-center justify-end gap-2">
        <Button variant="outline" onClick={() => copy(code)}>
          {t("python.copy")}
        </Button>
        <Button variant="outline" onClick={() => download(FILE, code, "text/x-python")}>
          {t("python.download")}
        </Button>
      </div>
      <ol
        ref={list}
        aria-label={t("python.code")}
        data-testid="python-code"
        className="rounded-lg border py-2 font-mono text-xs leading-5"
      >
        {lines.map((tokens, i) => {
          const line = i + 1;
          return (
            <li
              key={line}
              data-testid="python-line"
              data-line={line}
              data-selected={selected.has(line) || undefined}
              data-current={active.has(line) || undefined}
              data-lit={lit.has(line) || undefined}
              className={cn(
                "flex cursor-pointer border-l-2 border-transparent hover:bg-muted/60",
                lit.has(line) && "bg-muted/60",
                selected.has(line) && "border-selection bg-selection/10",
                active.has(line) && "border-selection bg-selection/20",
              )}
            >
              <span className="w-8 shrink-0 pr-3 text-right text-muted-foreground select-none">
                {line}
              </span>
              <pre className="whitespace-pre">
                {tokens.map((token, j) => (
                  // oxlint-disable-next-line react/no-array-index-key -- tokens are positional
                  <span key={j} className={COLOR[token.kind]} data-token={token.kind}>
                    {token.text}
                  </span>
                ))}
              </pre>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
