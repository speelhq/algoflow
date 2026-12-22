# Pages

A page is one screen of the application, addressed by a hash route.
This file states the pages and their routes, the layout of the Problem
page, the modes, Help and `⋯`, the Problems page, the Playground page,
the panel and its tabs, the first launch, the keyboard, touch, buttons,
the messages, the catalogs and the Japanese texts, how a value is written
on one line, the typefaces, headings and lines, and the verification.

## Pages and routes

The application has six pages, each addressed by a hash route:

- Problems: `#/`
- Problem: `#/p/<id>`
- Playground: `#/play` (Playground page)
- Playground program: `#/play/<id>`
- Modules: `#/modules` (`modules.md`, Pages)
- Module: `#/m/<name>` (`modules.md`, Pages)

A Playground program is the Problem page without the `Problem` tab, the
Input chart nodes, and `Submit` (`scope.md`, Curriculum, Playground
programs).

A Playground program's top bar differs from the Problem page's in four
things:

- `← Playground` instead of `← Problems`
- an editable title instead of the problem title
- no `Import…`, because the Playground page's `Import…` adds a program
  rather than replacing one (Playground page)
- a `⋯` with `Help` alone, because `Open in Playground` would copy the
  program under its own title

The Problems page has a 52 px header, which holds:

- the app name
- the tabs `Problems`, `Playground`, and `Modules`
- `?`, which opens Help (Help and `⋯`)
- the JA/EN switch

The Playground and Modules pages share this header.

Every page sets the browser tab title to `<title> — AlgoFlow`, where
`<title>` is:

- on a Problem page: the problem's title
- on a Playground program: the program's title
- on a Module page: the module's title or name (`modules.md`, Schema)
- on the other pages: the page name

The application shows the Problems page for:

- a hash that names no page
- a Problem route whose challenge id names no challenge

The application shows the Playground page for a Playground id that has
no key in storage (`language.md`, Storage, Where a program is stored),
because the learner was working in the Playground.

## Page layout

The Problem page is a top bar over two parts, the panel and the canvas,
and no third part, because the `Result` tab takes the place of a
floating variables card and an output strip, and the `Python` tab takes
the place of a right-hand pane, so the panel can widen to half the
viewport for a grid, an object graph, or code.

The top bar is 52 px high and holds:

- `← Problems`
- the title
- `Export` and `Import…` (`language.md`, Storage, Export and import)
- undo and redo
- `⋯` (Help and `⋯`)

When `migrate()` rejects the file, `Import…` changes nothing and shows
`problem.importFailed` in a dialog, because the top bar has no room for a
message.

The top bar holds no difficulty badge and no action on the program's
run: `Run` and `Submit` aren't in it, because starting a run and
pausing it would then sit at opposite edges of the page, and `Submit`
would read as having the same weight as `Run`, which tries one case.

The panel (Panel) is on the left. Its width:

- is 320 px by default
- is resizable from 280 px to 50 % of the viewport width
- persists under `algoflow:layout`

The canvas is on the right. It holds:

- the chart, or a class's attribute table
- the run bar, over the chart's top right (`run.md`, Run bar)
- below the chart, one bar that holds the path bar at its left
  (`chart.md`, Charts and the path bar) and the zoom at its right
  (`chart.md`, Zoom and highlight)

The layout store keeps the requested panel width with the lower bound
applied. One pure function applies the upper bound where the width is set
and where it is drawn, because the bound follows the viewport, and a store
that read `window.innerWidth` wouldn't run under the node tests and
would keep a stale bound after a resize.

The panel collapses to a 40 px rail from a toggle in its header. The
collapsed state persists under `algoflow:layout`.

`algoflow:layout` holds the record of `panel`, `collapsed`, and `speed`
directly, with no wrapper and no `version`, as `algoflow:progress` holds
its own (`challenges.md`, Progress). The layout store validates the
record when it sets a field and when it reads storage. A size that isn't
a number falls back to the default, and a size below the lower bound
becomes the lower bound, so a hand-edited or stale record never draws an
unusable panel, and a record of an older shape needs no `version` or
migration.

The Problem page, during a run, looks like this:

```
┌──────────────────────────────────────────────────────────────────────┐
│ ← Problems  FizzBuzz                                         ↶ ↷  ⋯ │
├─────────────────────┬────────────────────────────────────────────────┤
│ Problem Result Py…  │                ┌─────────────────────────────┐ │
│                     │                │ Pause |◀ ▶| ⤼ ▶▶ ■  ◔ ▾     │ │
│ Case n ← 15 ▾ Submit│                │ ━━●━━━━━━━━━  step 23 of 124│ │
│ Step                │                └─────────────────────────────┘ │
│  3 % 15 == 0 ? No   │                 ● Start                        │
│ Variables           │                 Input n ← 15 ▾                 │
│  n ← 15             │                 ◇ next in range(1, n + 1) ✓    │
│  i ← 3              │                  │ Yes                         │
│ Output   Expected   │                 i ← next                       │
│  1        1         │                 ◇ i % 15 == 0 ✗                │
│  2        2         ├────────────────────────────────────────────────┤
│                     │ ▾ main                              −  100%  + │
└─────────────────────┴────────────────────────────────────────────────┘
```

## Modes

A mode decides what the canvas of a Problem page or a Playground program
shows and what the learner can do on the page. The page is always in one
of three modes:

- build mode: the chart shows the learner's program, and the learner
  edits it
- solution mode, on a Problem page only: the chart shows the solution,
  read-only (Panel, Problem tab)
- run mode: a run is on the chart, while the driver's `status` isn't
  `idle` (`interpreter.md`, Driver, Published state)

A run in run mode is in one of two states, by the driver's `status`:

- running: `playing` or `paused`
- ended: `done` or `error` (`interpreter.md`, Driver, Steps and batches)

## Help and `⋯`

Help is a dialog, opened from `⋯` or the header's `?`. It holds the
keyboard table (Keyboard), because the table has no other place.

Help also holds three lines that describe the loop: build the program,
run it on one input, submit. It doesn't hold the problem's description,
because that would mean nothing on the Problems page, which has no
problem open.

Help's texts are under `app.help.*`, and it has no external links.

On a Problem page, `⋯` opens a menu of `Open in Playground` and
`Help`.

`Open in Playground` creates a Playground program from the current
program and opens it. The new program takes the problem's title,
because the Problem page never shows its program's own title.

Each input becomes an assignment of the chosen case's value
(`chart.md`, Input chart nodes) at the top of `main`, in the form that
`emitter.md` writes inputs in.

## Problems page

The Problems page lists every problem by study plan, and a row opens
the Problem page. A problem row shows:

- a status icon: a check when solved, a dot when attempted, or blank
- the title
- the difficulty: `Easy`, `Medium`, or `Hard`
- the topic tags

Below the header, the page shows one section per plan, in the order of
`challenges.md`, Study plans. A section shows:

- the title
- the one-line description
- `n of m solved`
- the plan's button
- the plan's rows, in plan order

The page has no filters and no overall progress meter, because the
plans' order says which problem to attempt next, a filter row suits
thousands of problems, and a meter or a `blocks used` column helps no
beginner choose.

Topics stay as tags, so a row says what it practices.

A plan's button depends on the plan's progress entries
(`challenges.md`, Progress):

- while no problem of the plan has an entry: `Start`, for the plan's
  first problem
- once a problem of the plan has an entry and while one is unsolved:
  `Continue: <title>`, where `<title>` is the first unsolved problem
- once every problem is solved: no button

A problem's progress entry sets its status icon, and a plan's
`n of m solved` counts its solved problems.

Topics are fixed (`challenge.topic.<key>`):

- `Output`
- `Variables`
- `Loops`
- `Conditions`
- `Lists`
- `Searching`
- `Sorting`
- `Recursion`
- `Dictionaries`
- `Classes`

## Playground page

The Playground page lists the Playground programs and makes new ones.
Under the header, a card holds:

- `Playground`
- a one-line description (`playground.description`)
- `Import…`
- `New`

Below the card is one row per Playground program, ordered by last edit
with the latest first. A row shows:

- the title
- the time of its last edit
- `Delete`

While there is no program, the page shows `playground.empty`.

A row opens its program.

The card's and a row's controls:

- `New` opens an empty program titled `playground.untitled`.
- `Import…` (`language.md`, Storage) adds a program from a file. When
  `migrate()` rejects the file, `Import…` adds nothing and shows
  `playground.importFailed`. Otherwise, `Import…` opens the program it
  added rather than leaving the learner at the list, because a learner
  imports a file to work on it.
- `Delete` asks for confirmation in a dialog, then removes the program
  from storage.

A program whose title is empty or holds only spaces shows
`playground.untitled` in its row, in the delete dialog, in the browser
tab (Pages and routes), and in the name of the file that Export writes
(`language.md`, Storage, Export and import), because spaces give the
learner nothing to recognize the program by.

The title field shows the title as the learner typed it.

## Panel

The panel is the left part of a Problem page, a Playground program,
and a Module page, and it holds the page's tabs.

### Tabs

The panel's tabs depend on the page:

- a Problem page: `Problem`, `Result`, and `Python`
- a Playground program and a Module page: `Result` and `Python`

A page opens on its first tab. `Run`, `Submit`, and `Test`
(`modules.md`, Cases) select `Result`. `Run` also opens the panel when
it is collapsed (`run.md`, Run bar, Starting a run).

Nothing selects `Python` or returns to `Problem` automatically, because
Python shown by default, or as a fragment per block, would teach syntax
before the learner understands the flow.

### Problem tab

The `Problem` tab shows, in order:

- the title, the difficulty, and the topic tags
- the problem's description, rendered as Markdown
- `Example`
- `Cases used by Submit`
- `Hints`, with `n of 3 shown` and `Show next hint`
- `Solution`, with `Show solution`

`Example` shows the first test's inputs and its expected output, one
line per value. It writes each input as its Input chart node does
(`chart.md`, Input chart nodes), with the whole value (Values on one
line). For example: `Input n ← 15`.

An output of more than eight lines in `Example` folds to its first five
and a line that gives the count of the others, such as `12 more lines`.
The line gives the count in words, as the call stack's folded segment does
(`run.md`, Call stack).

`Cases used by Submit` shows the inputs of every test.

`Hints` reveals one hint per click on `Show next hint` and shows
`n of 3 shown`. The hints are a section of the `Problem` tab, because a
hint refers to the description, which a tab of their own would hide.

The application records the number of hints shown (`challenges.md`,
Progress).

`Solution` offers the solution, because hiding it would send
self-learners elsewhere.

`Show solution` shows the solution in the canvas, read-only, under a
band `Solution` that holds `Load into my program` and
`Back to my program`. A flowchart with branches doesn't fit the 320 px
panel, so the solution takes the chart's place.

`Load into my program` replaces the program with the solution as one
undoable edit (`language.md`, Edits), so the learner can change what
they would otherwise only read.

`Compare with the solution` in an accepted submission (`run.md`,
Submission, Accepted) does what `Show solution` does.

The application records that the solution was shown (`challenges.md`,
Progress).

`Run` and `Submit` act on the learner's program. While the solution is
shown, either one first returns the canvas to the learner's program,
because a run under the solution's chart would put the highlight, the
marks, and the narration on a chart other than the one running.

In run mode, `Submit`, `Show solution`, and `Compare with the solution`
are disabled, because showing the solution or choosing another case in
run mode would replace what the run bar drives, so `Show solution` and
the case selector wait for `Stop`, as editing does.

The application renders a challenge's Markdown texts (`description`,
`hints`, and `takeaway`; `challenges.md`, Schema) in four forms:

- paragraphs separated by a blank line
- `` `code` ``
- `**bold**`
- `*italic*`

The application shows any other Markdown as written.

The application renders the four forms as React elements, so no HTML
string needs sanitizing. A Markdown library was rejected, because it
would bring a dependency, an HTML sanitizer for its output, and
headings, tables, and links that a description in a 320 px panel
shouldn't hold.

### Result tab

The `Result` tab shows one case. In run mode, it holds, from the top:

- the case selector, which shows the same choice as the Input chart nodes
  (`chart.md`, Input chart nodes), with `Submit` (`run.md`, Submission)
  beside it on a Problem page
- the narration (`run.md`, Narration), under the heading `Step`
- `Variables`: the variables of the shown frame (`run.md`, Call stack),
  one row each
- the verdict (`challenges.md`, Judging), over `Output`, the lines
  printed so far, and `Expected`

The narration stands above `Variables`, because it names the values that
`Variables` shows.

`Variables` gives each variable one row, which writes the variable with
its value on one line, whatever the value holds (Values on one line).

The row of a list, a dict, or an object starts with a toggle that opens
the value's items under the row, one line each:

- a list's item as `index: value`
- a dict's entry as `key: value`
- an object's attribute as `name: value`

An item that is itself a list, a dict, or an object starts with a toggle
of its own, so the learner opens a nested value one level at a time. A
row opens its items because it is cut at the panel's edge (Values on one
line), so the learner opens it to read every item.

A list or a dict with no items has no toggle, because it has nothing to
open.

A list of more than 100 items opens into ranges of its items instead of
one line per item. A range's line writes the indexes it holds, such as
`[0 … 99]`, and opens as a row does. Each range holds 100 items, or
100 ranges of 100 for a list of more than 10,000 items, and so on, so no
opened line holds more than 100 lines under it. One line per item was
rejected, because a list of thousands of items would push the rows
under it and `Output` out of sight. Chrome DevTools and the debugger of
VS Code open a long array the same way, so a learner meets the same form
there.

An opened line stays open across steps, frames, and runs until the
learner closes it, because the learner opens it to follow its items
while the run goes on, and a line that closed at every run would have to
be opened again. The page keeps each opened line by its routine, its
variable, and the index or key of each item that leads to it, so an
item's line stays open when its list grows into ranges. It keeps a
range's line by its first index and the number of items its ranges
hold, such as 100, so the last range stays open when the list grows. It
closes every line when it opens another program.

A loop's variable has a row only while the run is inside its loop, from
the loop's first take to the check that ends the loop, because no
statement elsewhere can read it (`language.md`, Scope, Visibility).
Keeping the row after the loop, as Python keeps the variable, was
rejected, because the row would then show the value of whichever loop of
that name ran last.

Each step highlights (`views.md`, Highlight), for each place that it
read or wrote, the innermost line of `Variables` that shows the place:
the item's own line while the rows around it are open, or else the
innermost closed line around it. A highlight moves no line and opens no
row. A variable's own row is highlighted only when the step assigns the
variable, because reading a variable emits no event (`interpreter.md`,
Events, `read`). Highlighting each value that differs from the step
before was rejected, because a step that only compares items would then
highlight nothing.

A highlight lights the line's text alone: from its label to its value's
last character, or to the closing mark of a value cut at the panel's
edge, with the spaces between them. The light reaches 4 px past each end
of the text, so no character touches its edge, and the indent, the
toggle's chevron, and the rest of the line stay unlit. These
alternatives were rejected:

- lighting the whole line, because two lit lines next to each other then
  join into one band, so the two items that a comparison read look like
  one place
- lighting the value alone, as VS Code's Variables view lights a changed
  value, because the highlight marks a place that the step read or
  wrote, and a value of one character would light a mark too small to
  find

In build mode, the tab holds the case selector with `Submit`, and
`Output` beside `Expected`. `Step` and `Variables` show only in run mode,
as the run bar's second row does (`run.md`, Run bar, Controls). Showing
them in build mode, empty or with `Run to see the values`, was rejected,
because before a run they hold nothing to read.

In run mode, the page disables the case selector.

When the case is one of the challenge's tests and expects `stdout`,
`Expected` stands beside `Output`. The tab aligns the two line by line,
with a blank cell where one side has no line.

In run mode, until the run has ended, the tab draws muted each
`Expected` line beyond the lines printed so far.

Each expected variable is a row that shows its value beside its
expected value. When the program never gave the variable a value, its
value is blank.

When the run ends on one of the challenge's tests, the tab shows that
test's verdict (`challenges.md`, Judging), and it highlights the first
output row that differs, or else the first variable row that differs.

After a submission, the tab adds what `run.md`, Submission, states.

A Playground program has no case selector and no `Expected`.

### Python tab

The `Python` tab shows the emitted code with line numbers
(`emitter.md`).

The tab colors keywords, strings, numbers, and comments, and nothing
else.

The tab writes the inputs with the values of the chosen case
(`chart.md`, Input chart nodes).

No other part of the page shows the Python file.

The tab's lines and the chart nodes are linked:

- Hovering a line outlines its chart node, and hovering a `def` line
  outlines its function's `Start` chart node.
- Hovering a block's chart node lights its lines, and hovering a
  function's `Start` chart node lights its `def` line. A link from the
  lines alone was rejected, because the learner also looks for a block's
  code from the chart.
- Selecting a block highlights its lines.
- Clicking a line selects its statement block and, for a line in a
  function's body, shows that function's chart (`chart.md`, Charts and
  the path bar). Clicking a `def` line clears the selection (`chart.md`,
  Editing on the chart, Selection and keys) and shows its function's
  chart.
- In run mode, the line of the current statement is highlighted.

In run mode, the tab scrolls the current statement's line into view.
Otherwise it scrolls the selected block's lines into view. It scrolls by
the least distance, when that statement or the selection changes and
when the tab opens. Leaving the tab where it is was rejected, because a
highlighted line out of view tells the learner nothing.

While the solution is shown (Problem tab), the tab shows the solution's
code, and its lines link to the solution's chart, because the learner
reads the solution as Python beside its chart. A click on a line then
selects nothing, because the solution is read-only.

`Copy` and a `.py` download act on the shown file.

When the program uses modules, a file row switches among `main.py` and
one `<name>.py` per module (`emitter.md`). A module's file:

- in a program's tab: is read-only, has no links to the chart nodes,
  and carries `Open module <name>` (`modules.md`, Operations)
- on a Module page: is the shown file, with every link to its chart nodes

## First launch

With no `localStorage` data, the application opens the first problem
of the first study plan. When neither `algoflow:progress` nor any
`algoflow:program:*` key exists, the application finds no data.
`algoflow:layout` doesn't count, because it records no work, and the
layout store writes it as soon as the panel is resized.

When the application loads at the Problems route, it checks once for
data, because the first problem records nothing until its first
submission, hint, or shown solution, so every click on `← Problems`
would come straight back to it.

## Keyboard

A Problem page and a Playground program answer these keys:

| Keys                         | Action                              |
| ---------------------------- | ----------------------------------- |
| Delete, Backspace            | remove selected block while its editor is closed (`chart.md`, Editing on the chart, Selection and keys) |
| Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z | undo, redo                          |
| Ctrl/Cmd+D                   | duplicate                           |
| Ctrl/Cmd+Enter               | the play button (`run.md`, Run bar): Run, Pause, Play, Replay |
| →, ←                         | Step, Back (run mode)               |
| Shift+→                      | Step over (run mode)                |
| Ctrl/Cmd+→                   | Skip (run mode)                     |
| Esc                          | close menu or editor, clear selection; in run mode, clear the breakpoint before the run has ended, else Stop |
| Tab, Shift+Tab               | next, previous field or control of the block editor, and the editor itself past its last and before its first (`editor.md`, Block editor) |
| ↑, ↓                         | move the highlight in the block menu and in the editor's list (`editor.md`, Block menu; Value list) |
| ←, →                         | previous, next character of a value line's text, and at its ends the previous, next field of the lines (`editor.md`, Value line, Keys) |
| Enter                        | choose the highlighted entry, and in a target's line, when it leaves a target, go to the next field (`editor.md`, Targets); else close the editor, keeping the selection |

## Touch

Every action that a mouse takes has a way by touch that needs no hover,
because a touch screen has no hover.

A long press is a touch held for 500 ms that moves at most 10 px. By
default, iPadOS recognizes a long press after 0.5 s and lets the finger
move 10 points.

A long press on an icon button, such as `Step` or `Duplicate`, shows the
name that hovering it shows, and lifting the finger then presses
nothing. The name shows on a long press, because the Material and
Windows design guidelines show a tooltip on a long press.

What a long press shows, a button's name or a block menu entry's help
(`editor.md`, Block menu), stays for 1.5 s after the finger lifts.

The handle between the panel and the canvas takes touches 44 px across,
drawn at its present width, because Apple's Human Interface Guidelines
ask for touch targets of 44 pt.

A touch on a control within those 44 px, such as a button, a field, or
a chart node, goes to the control and not to the handle, because the
learner aims at the control they see, and the handle's 44 px are not
drawn. A touch on a button includes a touch anywhere in its press area
(Buttons).

Keeping every control out of the handle's 44 px was rejected, because
the canvas scrolls its chart nodes under the handle.

## Buttons

Every button outside the chart takes presses across its press area,
which holds the whole button, by touch and by mouse. `chart.md` states
the chart's own targets.

No two buttons' press areas overlap.

## Messages

This section states the keys and the wording of the texts that report
a diagnostic, a parse error, or a runtime error. Every diagnostic,
parse, and runtime code has the key `error.<code>` in `en.json`, and
that key's text takes the code's params (`language.md`, Validation;
`parser.md`; `interpreter.md`, Errors).

A message, a `help` text, and an explanation say that a variable gets
or has a value, never that it is created, because a variable has no
form of its own for its first value (`blocks.md`, Notation).

The message of `E_DECLARE_FIRST` says why the variable can lack a value,
not what to do, because two changes fix it. The learner can give the
variable a value before the `if` or the loop, or on the path that gives it
none. `Give {name} a value before the if or loop` was rejected, because it
hid an `else` that the learner had forgotten.

## Catalogs

A catalog holds the strings of one locale that the application words.
All strings are in `src/i18n/en.json` and `src/i18n/ja.json`.

A namespace holds the texts of one part of the screen. `challenge.*`,
`block.*`, and `error.*` hold the texts of one kind of data instead,
wherever it shows. The namespaces are:

- `app.*`: what every page shares: the header, the browser tab's title,
  Help (Help and `⋯`), and the notice for a narrow window
- `problems.*`: the Problems page
- `problem.*`: the Problem page: its top bar and `⋯`, which a Playground
  program shares, its panel, and the `Problem` tab, with the band that
  `Show solution` opens
- `playground.*`: the Playground page, and what a Playground program's
  top bar holds that a Problem page's doesn't (Pages and routes)
- `modules.*`: the Modules and Module pages (`modules.md`, Pages)
- `chart.*`: the chart, its path bar, its connectors, its zoom, and the
  marks it draws
- `menu.*`: the block menu
- `editor.*`: the block editor, its value lines, and the value list
- `run.*`: the run bar and the narration
- `result.*`: the `Result` tab
- `python.*`: the `Python` tab
- `challenge.*`: a challenge's difficulty and topics (`challenges.md`,
  Schema)
- `block.*`: each block definition's texts (`blocks.md`, Catalog keys)
- `error.*`: each code's message (Messages)

A text that several parts show for one thing has one key, in the
namespace of the part whose statement defines the thing. For example:
the narration repeats an edge's label from `chart.*`.

The texts of one control or field are the leaves of one key, with these
names:

- `label`: its name, shown or read aloud
- `text`: what it shows besides its name
- `help`: a sentence that explains it
- `hint`: what it shows while it is empty

For example: `chart.zoomReset.label` is `Zoom to 100 %`, and
`chart.zoomReset.text` is `{n}%`.

A control's symbol and a mark are icons of `lucide-react`, and no
catalog text holds them, because the block editor and the primitives
already draw their icons with it, and a fallback font draws a symbol
that the page's typefaces don't hold differently on each system
(Typefaces).

The status icon of a problem row, a diamond's mark, a comparison's
mark, a case's verdict, and a case's chip draw an icon where the spec
writes `✓`, `✗`, or `•` (`run.md`, Path and marks; Submission).

The catalog names a control whose face shows only an icon by its
`label`, which a screen reader reads.

A label that holds an arrow, such as `Next problem →`, keeps it in its
one text, because the page's typefaces draw `←`, `→`, and `↔`
(Typefaces).

A control or field whose only text is its label has a key of its own,
such as `chart.path`.

A key that holds the texts of a section, a band, or a dialog names each
text for what it is. For example: `problem.solution.load` is the band's
`Load into my program`.

A change adds a key together with the code that renders it, so the
writer words the key once the UI exists, and no translator is asked for
an unused string.

### The key check

`pnpm check` checks the keys that the
code names against the keys that the catalogs hold. It fails on a
`t()` call in `src/` whose first argument is a string literal that
`en.json` doesn't hold. The check doesn't scan `*.d.ts` files or test
files, because test files call `t()` with unknown keys on purpose.

The check reads each file with `oxc-parser`, so it doesn't read
comments. A pattern over the text was rejected, because it can't tell a
comment from code, or read a template literal that spans lines or nests
another.

A call counts only when its callee is the name `t`. For example: `at(`
and `obj.t(` don't count.

TypeScript, not the check, checks a template literal passed to `t()`
without a cast to `MessageKey`, so it yields only keys of
`MessageKey`.

`pnpm check` fails on a scanned file that `oxc-parser` rejects.

`pnpm check` fails on a key of `en.json` that no scanned file names. A
string literal, or a template literal with no placeholder, that is the
whole key names it wherever it stands. For example: a `t()` argument,
a branch of a ternary, a value of a map, or a narration's `key`.

When a template literal is one of these, it names every key its text
matches:

- `t()`'s first argument itself
- a branch of a conditional or logical expression in that argument

A list of each family's members was rejected, because it would repeat the
union the code already types, beside the template literal that builds the
family's keys.

Each placeholder stands for one segment: a run of characters other
than `.`. For example: `` t(`challenge.topic.${topic}`) `` names every
`challenge.topic.*` key.

A template literal with a placeholder names no key when it begins with
the placeholder or stands in neither place of that list, because one
that begins with a placeholder would match every key. For example: a
storage key's `${prefix}${id}`.

The check names the keys built from data with the functions that build
them:

- `block.<key>.<part>` (`blockKey`), under `blockPrefix(key)` for each
  key the registry holds
- `error.<code>` (`errorKey`), for each code of `ERROR_CODES`, which
  joins `DIAGNOSTIC_CODES`, `RUNTIME_CODES`, and `PARSE_CODES`

A template literal passed to `t()` with a cast to `MessageKey` names no
key, because TypeScript doesn't check what it yields, and its pattern
would match a whole namespace.

The check doesn't report a key left behind in two cases:

- a member leaves a family whose template literal remains, because a
  family's members are a type, which the check doesn't read without the
  type checker
- a named value list entry or a slot's name leaves a registered block
  definition, because naming a block definition's keys one by one would
  copy `blocks.md`, Catalog keys, into the check, beside the code that
  builds them

The check does report a removed block definition's keys.

`pnpm check` fails on a key that one locale holds and the other doesn't.

### Japanese

The Japanese locale writes a label, a value list entry, and a button in
plain form or as a noun, the way a command is named. For example:
`block.binop.mod.label` and `editor.duplicate`. It writes `help` texts, explanations, messages, and
the narration in polite form, because they are spoken to the learner.

A `help` text gives a term's technical word in parentheses. For
example: the loanword for "loop" beside its Japanese word.

`src/i18n/glossary.json` lists, for each term:

- the English term
- the Japanese word the Japanese texts call it by
- the technical word a `help` text gives in parentheses, where the term
  has one
- the words avoided for it

The learner can't tell two words for one thing from two things, and the
instructor teaches with the words the screens use, so one list serves
the writer and the reviewer of every Japanese text.

A term's Japanese word and technical word are its glossary words.

`pnpm check` fails on a text of `ja.json` that holds an avoided word,
and it names the key and the word. These were rejected:

- a glossary with no check, because a word that drifts would be found
  only when a review noticed it
- a check that a Japanese text holds a term's glossary word wherever its
  English holds the term, because a natural Japanese sentence often
  leaves the term out, and each such text would need an exception

The check compares the words after Unicode NFKC normalization, so it
finds a half-width katakana word too.

`pnpm check` fails on a glossary that does one of these:

- lists a term twice
- gives one glossary word to two terms
- avoids a word that is a glossary word or part of one

A glossary avoids no part of a glossary word, because Japanese has no
spaces between words, so an avoided word is found inside a longer one.

When a text fails although its word is right, the writer rewords the
text or removes the word from the avoided words. The glossary exempts
no key or file, because an exemption kept by key goes stale while the
texts change.

### `t()`

`t(key, params?)` accepts only keys of `en.json`, whose type
`MessageKey` is derived from the file. It does three things:

- replaces `{name}` placeholders from `params`
- falls back from the current locale to `en`
- returns the key itself when no text exists

### Changing the language

On a change of language, the application rebuilds the part of the
page below the header, keyed by the locale, so every component and memo
there is made in the new language. A reload was rejected, because it
shows a blank page and moves the keyboard focus off the switch. A
re-render in place was rejected, because every memo whose result holds
text would have to list the language, while rebuilding the page leaves
a rule only for the three places that keep text beyond it.

On a change of language, the application renders the header again in
place, so the switch keeps the keyboard focus.

Rebuilding the page doesn't reach three places, so each has its own
rule:

- The header memoizes no text.
- A module-level cache of text keeps one entry per locale. For
  example: the value list's entries.
- A store holds keys and codes, not texts.

A title the application gives a program is the learner's data and
keeps the language it was given in. Such a title is
`playground.untitled`, or the problem's title that `Open in Playground`
gives.

`<html lang>` is the current locale, so a screen reader reads a text in
its language and the browser chooses fonts for it.

## Values on one line

A value written on one line is written as a block's notation writes it.
Such a value stands in an Input chart node, a case label, the case menu,
`Example`, the narration, a `Result` row, and `Variables`. The forms:

- a number as Python's `str()` writes it: `3`, `2.0`
- `True`, `False`, `None`
- a text in double quotes: `"Fizz"`
- a list as `[1, "a"]`
- a dict as `{"a": 1, 3: 2}`
- an object as its class name and its attributes:
  `Node(val=1, next=Node(...))`

A list's and a dict's items are written by the same rule and separated
by `, `.

A text is written as the emitter writes a text literal, its escapes
included (`emitter.md`, Literals), so a text that holds a line break
stays on one line, and a quote inside a text doesn't hide where the text
ends. Python's `repr()` was rejected, because it writes single quotes,
which the chart and a value line don't write. For example:
`"say \"hi\"\n"`.

An object is written as its class name and its attributes in their
order, each as `name=value`, and every object within its attributes is
written as its class name and `(...)`, so a value stays short and a chain
of objects that refer to each other still ends. Python's own form, such
as `<__main__.Node object at 0x7f3a>`, was rejected, because it shows no
attribute.

Every place that writes a value on one line keeps each space of a text,
so a text that holds two spaces in a row reads the same in each of them.

Every place writes the whole value, every item of a list included, up
to 300 characters (below), so one value reads the same in each place:

- `Example`, `Cases used by Submit`, the narration, and a `Result` row
  wrap a long value onto more lines.
- An Input chart node grows with its value, as a chart node grows with
  its text.
- A row of `Variables`, the case selector, the case menu, and a case
  chip each hold one line, and cut a value that doesn't fit at their
  edge.

A cut value ends in `…` and its closing `]`, `}`, `"`, or `)`, so the
line still shows where the value ends and that `…` stands for the rest
of it. For example: `is_prime ← [False, False, True…]`.

Every place cuts a value of more than 300 characters after its 300th
character the same way, because a list can hold 1,000,000 items
(`language.md`, Semantics, Ranges), and writing it whole holds the page
for seconds at each step that shows it. 300 characters are more than
the widest panel shows on one line, about 230 at half of a 3840 px
viewport, so a row of `Variables` is still cut at the panel's edge
before this cut shows.

A case label of several values cuts its longest values first, each to
the same length, and keeps every value's name, because the value that
the cut would hide can be the one that tells two cases apart. For
example: `nums ← [4, 9, 2…], target ← 7`.

These were rejected:

- a list's first six items and `...`, as Python's `reprlib.repr()`
  writes it, because the line would then hide items that fit, and a
  value too long for its line would still need a cut at the edge
- a cut after 1,000 characters, because the narration would then take
  about 30 lines of the panel for one value
- a summary such as `length 25`, because the first items tell a learner
  which case a value is
- wrapping a line of `Variables` or a case label, because the lines
  under it would then move whenever its value grows or shrinks
- `…` without the closing mark, because the line would then not show
  that the hidden part lies inside the value
- a case label cut at its end alone, because it would hide every value
  after a long one

A variable shown with its value in `Variables`, a `Result` row, a case
label, the case menu, an Input chart node, or `Example` is written as an
assignment writes it. For
example: `n ← 15`.

The variables of a case label and of the case menu are separated by
`, ` in every locale, as items are (`blocks.md`, Notation). For
example: `a ← 3, b ← 9`.

The narration states a variable and its value in a sentence (`run.md`,
Narration).

`Output` shows what `print` printed, as Python's `str()` writes it.

## Typefaces

The typefaces tell a program's code from the words around it:

- JetBrains Mono draws every chart node's text, a caption included, the
  lines of `Output` and `Expected`, and code. Code is:
  - a notation, a value line, the form a value list row writes, and a
    value on one line (Values on one line)
  - the `Python` tab, and a challenge text's `` `code` `` (Panel,
    Problem tab)
  - the code in the narration and in the explanation line (`editor.md`,
    Explanation line)
- Geist draws words: a catalog's text, a caption in its field, and the
  words of a sentence that holds code, such as the narration and the
  explanation line.

The narration and the explanation line draw their code as the `Problem`
tab draws a challenge text's `` `code` ``, so code looks the same in
every sentence of the page. Their code is:

- in the narration (`run.md`, Narration): each part of the sentence that
  holds a notation, a name, a location, a value on one line, or a
  `print`'s text. The words for a list or a dict that no variable
  references aren't code, such as `a list` before `[1]`.
- in the explanation line (`editor.md`, Explanation line): a key to type,
  a variable's or a function's name, an operation's notation, the
  statement where a variable first gets a value, a word that matches
  nothing, and the closest name to it

A label, a `help` text, a kind, a count, and `Yes` or `No` are words.
An error's message is words throughout, because the block editor draws a
diagnostic's message in Geist, and so does the chart a refused drop's.

These were rejected:

- Geist for code, because it draws `l`, `1`, and `I` nearly alike
- Geist for a caption on its chart node, because the chart would then
  draw its chart nodes in two typefaces

JetBrains Mono follows two more rules:

- It draws no ligature, because a ligature would draw `!=` as `≠` and
  `<=` as `≤`, the symbols of school that `blocks.md`, Notation,
  Symbols, rejects.
- It draws the `←`, `→`, and `↔` in the text that Geist draws, because
  Geist holds none of them, and a fallback font draws them differently
  on each system.

Every character of every catalog text lies in a `unicode-range` of a
face that the page loads, so no catalog text is drawn in a fallback
font.

## Headings and lines

Every section of the panel and every group of a list starts with a
heading: 0.75 rem (`text-xs`), uppercase, with wide tracking
(`tracking-wide`), semibold, in the muted color. For example: `Example`,
`Hints`, and `Solution` in the `Problem` tab, `Case`, `Step`,
`Variables`, `Output`, and `Expected` in the `Result` tab, the block
menu's `Loops`, and the value list's `Calculate`. Semibold is the weight
of the page's titles, and the small size and the muted color keep a
heading below what it names. A heading of regular weight was rejected,
because it read as a hint or a label, which are gray too.

A control that acts on a whole section stands on its heading's row. For
example: `Hints`, then `n of 3 shown` and `Show next hint`.

A caption inside one box names a part of that box and is no heading, so
it keeps the box's size and weight. For example: `Variables` inside
`Example`.

Inside a tab, a section is set apart by its heading and the space above
it, and no line divides two sections. A line bounds only a region of the
screen, such as the top bar, the panel's tabs, the canvas's bars, the
parts of the block editor (`editor.md`, Block editor), and a dialog's
footer, or divides the rows of a table. A line above some sections, such
as above `Hints` and `Solution`, was rejected, because it marked those
sections as a kind apart from the others, which they aren't.

## Verification

The end-to-end suite draws, in each locale:

- one screenshot per screen state: Problems, the first launch, Build,
  Run, Wrong Answer, Accepted, Solution, the Python tab, Run inside a
  function, Playground, a Playground program, a branch whose condition
  has `and` and `or` in build mode, that branch's answer where a
  comparison decides it and where a comparison is never checked, a chart
  node with the mark of a diagnostic,
  `Variables` with each variable on one row, with a row cut at the
  panel's edge, with a list's row open, with a long list opened into
  ranges, and with what a step read and wrote highlighted on an open
  row, on a closed row, and on a row cut at the panel's edge, Modules,
  and Module
- one screenshot per state of a part that opens over the canvas: the
  block menu, the block menu with the program's own functions, the Input
  chart node's menu, and the block editor while it shows a diagnostic's
  message, while it names a variable, where a value is expected, while a
  value is typed, after a number, after a list, after a check, while it
  sets an item, and on a loop inside a loop
- one per view (`views.md`): the views chosen by value, the object
  graph, and the views a learner switches to

The end-to-end suite switches the language on each page that holds the
switch, then draws that page and each screen state that has a
screenshot, and checks
that every text except a program's title is the same as when the page
is loaded in the chosen language.

A run of the end-to-end suite that updates snapshots writes the
screenshots to `e2e/screenshots/`. `pnpm screenshots` is such a run:
it passes `--update-snapshots`. Every other run writes them under
`test-results/`, because text antialiasing differs between runs, so
redrawing the tracked files on every run would leave changes to
discard.

CI compares each screenshot with its baseline.
