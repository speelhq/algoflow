// The list of the editor's focused slot: headed sections of rows, one highlighted, each with a
// note after its label; `Show all` as its last row.
import { useEffect, useRef } from "react";
import { t } from "@/i18n/t";
import { cn } from "@/lib/utils";
import type { NotationSpan } from "@/ui/chart/text";
import { Spans } from "./Spans";

export type ListItem = {
  key: string;
  /** The name, as spans, each drawn in its style: a variable's, a call's with its hints. */
  label: NotationSpan[];
  /** The label is code, a variable, a call, or the form a row writes, drawn in JetBrains Mono (`pages.md`, Typefaces). */
  code?: boolean;
  /** After the name, at the right: a variable's kind, or an entry's name beside its form. */
  note?: string;
  /** Text before the name (`New variable`). */
  lead?: string;
};
export type ListSection = { title: string; items: ListItem[] };

type Props = {
  sections: ListSection[];
  /** The index of the highlighted row across the sections, `Show all` last, or null. */
  highlight: number | null;
  /** The highlighted row shows the Enter key that chooses it. */
  enter: boolean;
  /** What a list with no row reads: `editor.noItems`, or `editor.inText` inside a text. */
  empty: string;
  onHighlight: (index: number) => void;
  onChoose: (index: number) => void;
  /** `Show all`, when the list offers it. */
  onShowAll?: () => void;
};

export function EditorList(props: Props) {
  const { sections, highlight, enter } = props;
  const highlighted = useRef<HTMLButtonElement>(null);
  const shown = useRef<HTMLDivElement>(null);
  // Only a row wholly out of sight is scrolled in: one the pointer can reach is partly in sight,
  // and scrolling it would move the rows under the pointer.
  useEffect(() => {
    const row = highlighted.current?.getBoundingClientRect();
    const view = shown.current?.getBoundingClientRect();
    if (highlight === null || !row || !view) return;
    if (row.bottom <= view.top || row.top >= view.bottom) {
      highlighted.current?.scrollIntoView({ block: "nearest" });
    }
  }, [highlight]);
  // Where each section's rows start in the count across sections.
  const starts = sections.map((_, i) =>
    sections.slice(0, i).reduce((count, section) => count + section.items.length, 0),
  );
  const rows = sections.reduce((count, section) => count + section.items.length, 0);
  return (
    <div
      ref={shown}
      className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 py-1.5"
      data-testid="value-list"
    >
      {rows === 0 && <p className="px-2 py-1 text-muted-foreground">{props.empty}</p>}
      {sections.map((section, s) => (
        // oxlint-disable-next-line react/no-array-index-key -- two sections may both have no title
        <section key={`${s}:${section.title}`} aria-label={section.title} className="flex flex-col">
          {section.title !== "" && (
            <h3 className="px-2 pt-1.5 pb-0.5 text-[0.7rem] tracking-wide text-muted-foreground uppercase">
              {section.title}
            </h3>
          )}
          {section.items.map((item, i) => {
            const at = (starts[s] ?? 0) + i;
            const on = highlight === at;
            return (
              <button
                key={item.key}
                ref={on ? highlighted : undefined}
                type="button"
                tabIndex={-1}
                data-row={item.key}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1 text-left",
                  on && "bg-selection/10",
                )}
                // Pressing a row keeps the keyboard where it is.
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => props.onHighlight(at)}
                onClick={() => props.onChoose(at)}
              >
                {item.lead && <span>{item.lead}</span>}
                <span className={cn(item.code && "font-mono")}>
                  <Spans spans={item.label} />
                </span>
                <span className="ml-auto text-xs text-muted-foreground">{item.note}</span>
                {on && enter && (
                  <kbd className="rounded border px-1 text-[0.7rem] text-muted-foreground">
                    {t("editor.enterKey")}
                  </kbd>
                )}
              </button>
            );
          })}
        </section>
      ))}
      {props.onShowAll && (
        <button
          ref={highlight === rows ? highlighted : undefined}
          type="button"
          tabIndex={-1}
          data-row="show-all"
          className={cn(
            "mt-1 w-full rounded-md px-2 py-1 text-left text-selection",
            highlight === rows && "bg-selection/10",
          )}
          onMouseDown={(event) => event.preventDefault()}
          onMouseMove={() => props.onHighlight(rows)}
          onClick={props.onShowAll}
        >
          {t("editor.showAll")}
        </button>
      )}
    </div>
  );
}
