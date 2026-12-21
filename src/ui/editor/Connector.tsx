// A `+` connector on an edge and the block menu it opens: a search over each entry's line, label,
// and help, then the groups in menu order, one entry highlighted, which hovering and ↑ and ↓ move
// and Enter in the search chooses; choosing an entry inserts it there.
import { useId, useMemo, useState } from "react";
import { PlusIcon } from "lucide-react";
import { t } from "@/i18n/t";
import type { Place } from "@/lang/types";
import { useProgram } from "@/store/program";
import { Tip } from "@/ui/app/touch";
import { isTouchDrag } from "@/ui/chart/scroll";
import { Input } from "@/ui/primitives/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/primitives/popover";
import { insertBlock } from "./edits";
import { isCompositionKey } from "./composition";
import { ListRow, RowGroup, rowId, rowStarts, useHighlightInSight } from "./EditorList";
import {
  isTyped,
  menuGroups,
  menuHighlight,
  menuKey,
  searchMenu,
  type BlockMenuEntry,
  type MenuState,
} from "./menu";

function Entries({ place, done }: { place: Place; done: () => void }) {
  const program = useProgram((s) => s.program);
  const [state, setState] = useState<MenuState>({ query: "", moved: null });
  const groups = useMemo(() => menuGroups(program, place), [program, place]);
  const shown = useMemo(() => searchMenu(groups, state.query), [groups, state.query]);
  const entries = shown.flatMap((group) => group.entries);
  const highlight = menuHighlight(state, entries);
  const { row, shown: list } = useHighlightInSight(highlight);
  const listId = useId();
  const choose = (entry: BlockMenuEntry) => {
    if (entry.disabled) return;
    done();
    insertBlock(entry.create(), place, entry.caret);
  };
  const starts = rowStarts(shown.map((group) => group.entries.length));
  return (
    <div className="flex flex-col gap-2" data-testid="block-menu">
      <Input
        value={state.query}
        placeholder={t("menu.search")}
        aria-label={t("menu.search")}
        // The search names the highlighted entry as a combobox names its listbox's active option
        // (WAI-ARIA's combobox pattern), so a screen reader reads it.
        role="combobox"
        aria-autocomplete="list"
        aria-expanded
        aria-controls={listId}
        aria-activedescendant={highlight === null ? undefined : rowId(listId, highlight)}
        onChange={(event) => setState({ query: event.target.value, moved: null })}
        onKeyDown={(event) => {
          // A key of an input method's composition is the composition's.
          if (isCompositionKey(event)) return;
          const result = menuKey(state, event, entries);
          if (!result.taken) return;
          event.preventDefault();
          setState(result.state);
          if (result.chosen) choose(result.chosen);
        }}
      />
      <div ref={list} className="max-h-96 overflow-y-auto">
        {shown.length === 0 && <p className="px-2 py-1 text-muted-foreground">{t("menu.empty")}</p>}
        <div id={listId} role="listbox" aria-label={t("menu.label")} className="flex flex-col">
          {shown.map((group, g) => (
            <RowGroup
              key={group.id}
              id={`${listId}-${group.id}`}
              title={group.title}
              headingClass="px-2 pt-2 pb-0.5"
            >
              {group.entries.map((entry, i) => {
                const at = (starts[g] ?? 0) + i;
                return (
                  <Tip
                    key={entry.id}
                    content={entry.help}
                    side="right"
                    // Past the menu's padding of 10 px, so the help stands beside the menu.
                    sideOffset={14}
                    longPress
                    trigger={<div />}
                  >
                    <ListRow
                      ref={highlight === at ? row : undefined}
                      id={rowId(listId, at)}
                      item={{
                        key: entry.id,
                        label: entry.line,
                        code: true,
                        // A disabled entry's reason stands in place of its label.
                        note: entry.disabled ?? entry.label,
                        disabled: entry.disabled !== undefined,
                      }}
                      on={highlight === at}
                      // `Enter` chooses an entry that the learner didn't point at while a word is
                      // typed (`editor.md`, Block menu).
                      enter={isTyped(state)}
                      data={{ "data-entry": entry.id }}
                      onHighlight={() =>
                        setState((s) => (s.moved === at ? s : { ...s, moved: at }))
                      }
                      onChoose={() => choose(entry)}
                    />
                  </Tip>
                );
              })}
            </RowGroup>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The `+` on an edge; `first` labels the one connector of an empty main. */
export function Connector({ place, first }: { place: Place; first: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        if (!isTouchDrag(details)) setOpen(next);
      }}
    >
      {/* The `+` sits on the edge; the first block's label stands beside it, clear of the edge. */}
      <div className="relative flex -translate-x-1/2 -translate-y-1/2 items-center">
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label={t("chart.connector")}
              data-testid="connector"
              data-place={`${place.parent}/${place.slot}/${place.index}`}
              // On a touch screen, a box 11 px wider on each side than the inside of the 1 px border
              // takes taps: 44 px across at 100 %, scaled with the chart as the `+` is (`chart.md`,
              // Connectors).
              className="relative flex size-6 cursor-pointer any-pointer-coarse:before:absolute any-pointer-coarse:before:-inset-2.75 any-pointer-coarse:before:rounded-full any-pointer-coarse:before:content-[''] items-center justify-center rounded-full border border-chart-line bg-background text-base leading-none text-foreground/75 hover:bg-accent"
            />
          }
        >
          <PlusIcon aria-hidden className="size-4" />
        </PopoverTrigger>
        {first && (
          <button
            type="button"
            className="absolute left-[calc(100%+0.75rem)] cursor-pointer rounded-md border border-selection/60 bg-selection/10 px-2 py-1 text-sm whitespace-nowrap"
            onClick={() => setOpen(true)}
          >
            {t("chart.addFirst")}
          </button>
        )}
      </div>
      {/* The narrowest container width that holds the widest entry (`editor.md`, Block menu). */}
      <PopoverContent side="right" align="start" className="w-lg" aria-label={t("menu.label")}>
        <Entries place={place} done={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
