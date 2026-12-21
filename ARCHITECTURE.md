# Architecture

AlgoFlow is a block-based tool for learning algorithms, and it runs entirely
in the browser (`docs/spec/scope/`). Its blocks cover a fixed subset of
Python. Functions and classes can be moved into modules and reused across
programs (`docs/spec/modules/`).

This file maps the code: what each folder owns and which spec it follows.
The choices that no change may undo without a proposal are in
`CLAUDE.md`, Fixed choices.

## Code map

Each layer depends only on the layers below it: `src/ui` on `src/store`,
and `src/store` on the core (`src/lang`, `src/blocks`, `src/runtime`,
`src/python`, `src/challenges`, and `src/i18n`). Nothing below `src/store`
depends on React, so the core runs under Vitest and in `scripts/check.ts`
without a browser.

Each entry names the spec that its folder follows, except
`src/ui/primitives` and `src/ui/hooks`, which no spec governs. A unit
test sits beside the code it tests, and `e2e/` holds the end-to-end
tests.

- `src/lang`: the `Program` AST (`types.ts`), `validate()`, pure edit
  functions that return a new `Program` (`edit.ts`), and the conversion
  between `Data` and `Value`, which places lists, dicts, and objects on the
  heap (`data.ts`). `validate()` returns `Diagnostic[]` and runs after every
  edit and before every run. `walk.ts` traverses blocks by their slots.
  `flow.ts` builds the flow graph of a routine from each block
  definition's `flow`, and the chart is laid out from it (`language.md`,
  Flow graph).
  `scope.ts` walks a program's statements once and
  says where each sits: its routine, the loops that hold it, and the
  variables visible there with what declares each (`language.md`, Scope,
  Visibility). Validation, the value list, and the block menu read that
  walk, and so does the one index of every block and function with its
  owner (`chart.md`, Shapes) and its routine, which `blocksById()`,
  `getOwner()`, and `getHoldingRoutine()` read. `declarationsUnder()`
  gives the variables that a region's statements declare, which the
  kinds, the name list, and `hoistAssign` read. `naming.ts` names loop
  variables from those scopes where `insertStmt` and `moveStmt` place a
  statement and where `migrate()` reads a program (`language.md`, Edits,
  Loop variables).
  Never change a `Program` in place: `validate()`,
  `refusedDefinitions()`, the scopes, the index, the kinds, and the flow
  graphs are memoized per `Program` object, and the undo history keeps earlier
  programs. Its spec is `docs/spec/language/language.md`.
- `src/blocks`: one block definition (`BlockDef`) per file. It owns its slots,
  `create()`, `run` (what the interpreter does), `python()` (the exact
  Python it emits), and `flow`, its part of the flow graph
  (`docs/spec/blocks/`). `registry.ts` is the only registry, and the
  interpreter, the emitter, the chart, the block menu, and the block
  editor all reach block definitions through it.
- `src/runtime`: `run()` walks each routine's flow graph and returns a
  `Runner` whose `next()` returns one event at a time, then `Done`, which
  counts the events and the visits of chart nodes
  (`docs/spec/runtime/interpreter.md`). Each event records one thing the run
  did, in the order Python would do it, and a run is deterministic. The
  driver groups events into the visible steps the UI shows, one visit of a
  chart node each (`src/store/steps.ts`).
- `src/python`: `emit()` produces the Python file and a map from each
  `NodeId` to its line. `parse()` turns typed expression text back into an
  `Expr`, and `unparse(parse(s))` is a fixed point. The emitted Python, not
  the interpreter, is the reference for how a program behaves. Its specs
  are `docs/spec/runtime/emitter.md` and `docs/spec/runtime/parser.md`.
- `src/challenges`: the challenge schema, the bundled challenges and study
  plans, and the judge (`judge.ts`), which `scripts/check.ts` also uses.
  Its spec is `docs/spec/challenges/challenges.md`.
- `src/i18n`: the catalog `en.json` and `t()`. Its spec is
  `docs/spec/ui/pages.md`, Messages; Catalogs.
- `src/store`: the Zustand stores, and the modules that work with them.
  `.claude/rules/store.md` names the spec of each store.
  - `program`: the open program, its undo history, and its persistence.
  - `playground`: the index of Playground programs.
  - `editor`: the panel's tab; the selected statement, whether its editor
    is open, and where it opens; the node outlined from a hovered Python
    line; whether the canvas shows the solution; the diagnostic `Run` or
    `Submit` led to; the unfinished statement, a field of whose lines has
    the keyboard; and the lines of `Variables` the learner opened.
  - `run`: the driver, which runs ahead and then plays back on a timer.
  - `submission`: the submission verdicts.
  - `progress`: each problem's status.
  - `layout`: the panel width, collapse, and playback speed.

  Each module below is the only place for its rule, so change the rule
  there:
  - `mode.ts` derives the page's mode (build, solution, running, ended)
    from `run` and `editor`, and every check of what the page allows reads
    it.
  - `batches.ts` is the one loop that works through a run in batches.
  - `steps.ts` reads a run one visible step at a time: one visit of a chart
    node, or the part of a visit that a call or a return splits off.
  - `open.ts` is the one way to open a page's program.
  - `storage.ts` holds every read and write of `localStorage`.

- `src/ui/primitives`: shadcn components generated on Base UI. Regenerate
  them as `.claude/rules/ui.md` describes. `src/lib/utils.ts` holds `cn()`
  and `clamp()`.
- `src/ui/app`: the page shell. `route.ts` parses the four hash routes by
  hand, each with at most one parameter, in one function with one
  `hashchange` listener that React reads through `useSyncExternalStore`. A
  router library would bring nested layouts, loaders, and history modes
  that a single page addressed by its hash doesn't use. The listener opens
  a route's program before it notifies React, so a page never renders with
  the previous page's program. The panel's resize handle is the app's own
  `ResizeHandle.tsx` rather than `react-resizable-panels`, which works in
  percentages where the spec gives sizes in pixels. `touch.tsx` holds
  the long press and `Tip`, the tooltip that a long press shows as hover
  does, which the other folders of `src/ui` use. Its spec is
  `docs/spec/ui/pages.md`.
- The rest of `src/ui`: React components, each following the spec of its
  part:
  - `src/ui/chart`: the chart (`docs/spec/ui/chart.md`), and the path and
    marks it draws during a run (`docs/spec/ui/run.md`).
  - `src/ui/editor`: the block menu, the block editor, and value lines
    (`docs/spec/ui/editor.md`).
  - `src/ui/run`: the narration, and the icon of a mark and of a case's
    verdict (`docs/spec/ui/run.md`).
  - `src/ui/problem`: the Problem page. Its canvas follows `chart.md`; its
    run bar, the actions of `Run` and `Submit`, and the submission follow
    `run.md`; and its panel, its tabs with the variables of its `Result`
    tab, and its keys follow `pages.md`, all in `docs/spec/ui/`.
  - `src/ui/problems` and `src/ui/playground`: the Problems page and the
    Playground page (`docs/spec/ui/pages.md`).
  - `src/ui/python`: the highlighting and the lines of the `Python` tab
    (`docs/spec/ui/pages.md`, Python tab).
  - `src/ui/text`: the Markdown that the panel shows, and the heading of
    every section and group (`docs/spec/ui/pages.md`).

  The chart is an SVG flowchart with a computed layout
  (`src/ui/chart/layout.ts`). Chart node text and the narration are plain
  strings from `src/ui/chart/text.ts` and `src/ui/run/narrate.ts`, and
  `text.ts` is the only code that splits a notation into its tokens. The
  block editor's state is a session that changes only through pure
  transitions (`src/ui/editor/session.ts`). A variable's view is chosen by
  the type of its value alone, never by block or challenge
  (`docs/spec/ui/views.md`).

- `challenges/<id>.json`: one file per challenge. `scripts/check.ts` runs
  every solution in both the interpreter and CPython and compares the
  results (`docs/spec/challenges/`).
