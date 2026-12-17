// The list of the editor's focused slot: headed sections of rows, one highlighted, each with a
// note after its label; `Show all` as its last row. Its rows are a listbox's options, which the
// value line names as a combobox does (WAI-ARIA's combobox pattern), so a screen reader reads the
// highlighted row. The block menu draws its entries with the same row (`ListRow`).
import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { t } from "@/i18n/t";
import { cn } from "@/lib/utils";
import type { NotationSpan } from "@/ui/chart/text";
import { Heading } from "@/ui/text/Heading";
import { RowSpans } from "./Spans";

export type ListItem = {
  key: string;
  /** The name, as spans, each drawn in its style: a variable's, a call's with its hints. */
  label: NotationSpan[];
  /** The label is code, a variable, a call, or the form a row writes, drawn in JetBrains Mono (`pages.md`, Typefaces). */
  code?: boolean;
  /**
   * After the name, at the right: a variable's kind, `New variable` beside a new name, an entry's
   * name beside its form, or why a disabled entry can't be chosen.
   */
  note?: string;
  /** The row can't be chosen, and it is drawn at half opacity (`editor.md`, Block menu). */
  disabled?: boolean;
};
export type ListSection = { title: string; items: ListItem[] };

/** Where each group's rows start in the count across groups, for groups of `sizes` rows. */
export function rowStarts(sizes: readonly number[]): number[] {
  return sizes.map((_, i) => sizes.slice(0, i).reduce((count, size) => count + size, 0));
}

/** A list's row's id, which the field's `aria-activedescendant` names while it is highlighted. */
export const rowId = (list: string, index: number) => `${list}-${index}`;

/**
 * The list's element and its highlighted row's, which scrolls into sight only when no part of it
 * is in sight: one the pointer can reach is partly in sight, and scrolling it would move the rows
 * under the pointer (`editor.md`, Block editor).
 */
export function useHighlightInSight(highlight: number | null) {
  const row = useRef<HTMLDivElement>(null);
  const shown = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = row.current?.getBoundingClientRect();
    const view = shown.current?.getBoundingClientRect();
    if (highlight === null || !box || !view) return;
    if (box.bottom <= view.top || box.top >= view.bottom) {
      row.current?.scrollIntoView({ block: "nearest" });
    }
  }, [highlight]);
  return { row, shown };
}

/**
 * A row of a list: its label, its note at the right, and `Enter` while it is highlighted and
 * `enter` says so.
 */
export function ListRow({
  ref,
  id,
  item,
  on,
  enter,
  data,
  onHighlight,
  onChoose,
}: {
  ref: Ref<HTMLDivElement> | undefined;
  id: string;
  item: ListItem;
  on: boolean;
  enter: boolean;
  /** The row's `data-*` attribute, which the tests read. */
  data: Record<`data-${string}`, string>;
  onHighlight: () => void;
  onChoose: () => void;
}) {
  return (
    // The field that the list belongs to takes the keys (`aria-activedescendant`), and a press
    // leaves the keyboard there.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the field takes the keys
    <div
      ref={ref}
      id={id}
      role="option"
      tabIndex={-1}
      aria-selected={on}
      aria-disabled={item.disabled || undefined}
      {...data}
      className={cn(
        "flex w-full cursor-default items-center gap-2 rounded-md px-2 py-1 text-left",
        on && "bg-selection/10",
        item.disabled && "opacity-50",
      )}
      onMouseDown={(event) => event.preventDefault()}
      onMouseMove={onHighlight}
      onClick={onChoose}
    >
      <span className={cn(item.code && "font-mono")}>
        <RowSpans spans={item.label} />
      </span>
      <span className="ml-auto text-xs text-muted-foreground">{item.note}</span>
      {on && enter && !item.disabled && (
        <kbd aria-hidden className="rounded border px-1 text-[0.7rem] text-muted-foreground">
          {t("editor.enterKey")}
        </kbd>
      )}
    </div>
  );
}

/**
 * A section of a list: its heading, which names the group of its rows, then the rows. A section
 * with no title is a group with no name.
 */
export function RowGroup(props: {
  id: string;
  title: string;
  headingClass: string;
  children: ReactNode;
}) {
  const heading = `${props.id}-title`;
  return (
    <div role="group" aria-labelledby={props.title === "" ? undefined : heading}>
      {props.title !== "" && (
        // The group's name, drawn as every heading is; it takes no heading's role, because a
        // listbox's group holds only options.
        <Heading role="presentation" id={heading} className={props.headingClass}>
          {props.title}
        </Heading>
      )}
      {props.children}
    </div>
  );
}

type Props = {
  /** The listbox's id, which the value line's `aria-controls` names. */
  id: string;
  /** The listbox's name: the field's. */
  label: string;
  sections: ListSection[];
  /** The index of the highlighted row across the sections, `Show all` last, or null. */
  highlight: number | null;
  /** The highlighted row shows the Enter key that chooses it. */
  enter: boolean;
  /**
   * What a list with no row reads: `editor.noItems`, `editor.inText` inside a text, or
   * `editor.noList` in a receiver that no variable can be.
   */
  empty: ReactNode;
  onHighlight: (index: number) => void;
  onChoose: (index: number) => void;
  /** `Show all`, when the list offers it. */
  onShowAll?: () => void;
};

export function EditorList(props: Props) {
  const { sections, highlight, enter } = props;
  const { row, shown } = useHighlightInSight(highlight);
  const starts = rowStarts(sections.map((section) => section.items.length));
  const rows = sections.reduce((count, section) => count + section.items.length, 0);
  return (
    <div
      ref={shown}
      className="flex min-h-0 flex-1 flex-col overflow-y-auto px-1.5 py-1.5"
      data-testid="value-list"
    >
      {rows === 0 && <p className="px-2 py-1 text-muted-foreground">{props.empty}</p>}
      <div id={props.id} role="listbox" aria-label={props.label} className="flex flex-col">
        {sections.map((section, s) => (
          <RowGroup
            // oxlint-disable-next-line react/no-array-index-key -- two sections may both have no title
            key={`${s}:${section.title}`}
            id={`${props.id}-g${s}`}
            title={section.title}
            headingClass="px-2 pt-1.5 pb-0.5"
          >
            {section.items.map((item, i) => {
              const at = (starts[s] ?? 0) + i;
              return (
                <ListRow
                  key={item.key}
                  id={rowId(props.id, at)}
                  item={item}
                  on={highlight === at}
                  enter={enter}
                  ref={highlight === at ? row : undefined}
                  data={{ "data-row": item.key }}
                  onHighlight={() => props.onHighlight(at)}
                  onChoose={() => props.onChoose(at)}
                />
              );
            })}
          </RowGroup>
        ))}
        {props.onShowAll && (
          // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the field takes the keys
          <div
            ref={highlight === rows ? row : undefined}
            id={rowId(props.id, rows)}
            role="option"
            tabIndex={-1}
            aria-selected={highlight === rows}
            data-row="show-all"
            className={cn(
              "mt-1 w-full cursor-default rounded-md px-2 py-1 text-left text-selection",
              highlight === rows && "bg-selection/10",
            )}
            onMouseDown={(event) => event.preventDefault()}
            onMouseMove={() => props.onHighlight(rows)}
            onClick={props.onShowAll}
          >
            {t("editor.showAll")}
          </div>
        )}
      </div>
    </div>
  );
}
