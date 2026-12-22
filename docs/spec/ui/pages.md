# Pages

A page is one screen of the application, and a hash route is its address.
This file states the pages and their routes, the layout of the Problem
page, the panel and its tabs, and the modes. It also states the keyboard,
touch, the messages, the catalogs, and how a value is written on one line.

## Pages and routes

The application has six pages:

- Problems: `#/`
- Problem: `#/p/<id>`
- Playground: `#/play` (Playground page)
- Playground program: `#/play/<id>`
- Modules: `#/modules` (`modules.md`, Pages)
- Module: `#/m/<name>` (`modules.md`, Pages)

A Playground program is the Problem page without the `Problem` tab, the
Input chart nodes, and `Submit` (`scope.md`, Curriculum, Playground
programs).

The top bar of a Playground program differs from the Problem page's in
four things:

- `← Playground` replaces `← Problems`.
- The title can be edited.
- `Export` comes before undo (`language.md`, Storage, Export and import).
- `⋯` has `Help` alone, because `Open in Playground` would copy the
  program under its own title.

The Problems, Playground, and Modules pages share one header. It shows:

- the app name
- the tabs `Problems`, `Playground`, and `Modules`
- `?`, which opens Help (Help and `⋯`)
- the JA/EN switch

Every page sets the title of the browser tab to `<title> — AlgoFlow`.
`<title>` is:

- on a Problem page: the problem's title
- on a Playground program: the program's title
- on a Module page: the module's title or name (`modules.md`, Schema)
- on the other pages: the page's name

The application shows the Problems page for:

- a hash that names no page
- a Problem route whose challenge id names no challenge

The application shows the Playground page for a Playground id that has no
key in storage (`language.md`, Storage, Where a program is stored),
because the learner was working in the Playground.

## Page layout

The Problem page is a top bar over two parts, the panel and the canvas,
and no third part. The variables, the output, and the Python code are in
the panel's tabs. The panel can therefore widen to half of the viewport
for them.

The top bar has, from the left:

- `← Problems`
- the title
- undo and redo
- `⋯` (Help and `⋯`)

The top bar shows no difficulty badge.

The top bar has no action on the program's run, so neither `Run` nor
`Submit` is there. With `Run` in the top bar, a learner would start a run
and pause it at opposite edges of the page. `Submit` would also look as
important as `Run`, which tries one case.

The panel (Panel) is on the left. Its width:

- is 320 px by default
- can be dragged from 280 px to 50 % of the viewport's width
- persists under `algoflow:layout`

The canvas is on the right. It has:

- the chart, or a class's attribute table
- the run bar, over the chart's top right (`run.md`, Run bar)
- one bar below the chart, with the path bar on its left (`chart.md`,
  Charts and the path bar) and the zoom on its right (`chart.md`, Zoom and
  highlight)

`panelWidth()`, a pure function, bounds the width where it is set and
where it is drawn. The layout store itself applies only the lower bound,
when it reads storage. The upper bound changes with the viewport, so a
store that read `window.innerWidth` would keep an old bound after a
resize. That store also wouldn't run in the node tests.

The stored width stays when the viewport shrinks, so the panel is as wide
again when the viewport grows back.

A toggle in the panel's header collapses the panel to a rail. The
collapsed state persists under `algoflow:layout`.

`algoflow:layout` stores one record with the fields `panel`, `collapsed`,
and `speed`. The record has no wrapper and no `version`, as the record of
`algoflow:progress` has none (`challenges.md`, Progress).

The layout store validates the record when it sets a field and when it
reads storage. A size that isn't a number becomes the default. A size
below the lower bound becomes the lower bound. A record that is old or
edited by hand therefore never draws an unusable panel, and needs no
migration.

## Modes

A mode decides what the canvas of a Problem page or a Playground program
shows, and what the learner can do on the page. The page is always in one
of three modes:

- build mode: the chart shows the learner's program, and the learner
  edits it
- solution mode, on a Problem page only: the chart shows the solution,
  read-only (Panel, Problem tab)
- run mode: the chart shows a run, and the driver's `status` isn't `idle`
  (`interpreter.md`, Driver, Published state)

A run in run mode is in one of two states, by the driver's `status`:

- running: `playing` or `paused`
- ended: `done` or `error` (`interpreter.md`, Driver, Steps and batches)

## Help and `⋯`

Help is a dialog that `⋯` and the header's `?` open. It holds the keyboard
table (Keyboard), because the table has no other place.

Help also describes the loop in three lines: build the program, run it on
one input, submit. It doesn't show the problem's description, because the
Problems page, which opens Help too, has no problem open.

Help's texts are under `app.help.*`. Help has no external links.

On a Problem page, `⋯` opens a menu of `Open in Playground` and `Help`.

`Open in Playground` creates a Playground program from the current program
and opens it. The new program gets the problem's title, because the
Problem page never shows its program's own title.

In the new program, each input becomes an assignment at the top of `main`.
The assignment gives the input its value in the chosen case (`chart.md`,
Input chart nodes), in the form that `emitter.md` writes inputs in.

## Problems page

The Problems page lists every problem by study plan. A problem's row opens
its Problem page. The row shows:

- a status icon: a check when solved, a dot when attempted, or nothing
- the title
- the difficulty: `Easy`, `Medium`, or `Hard`
- the topic tags

Below the header, the page has one section per plan, in the order of
`challenges.md`, Study plans. A section shows:

- the plan's title
- the plan's one-line description
- `n of m solved`
- the plan's button
- the plan's rows, in plan order

The page has no overall progress meter. It has no filters either, because
the order of the plans already says which problem to try next.

A plan's button depends on the progress entries of the plan's problems
(`challenges.md`, Progress):

- while no problem has an entry: `Start`, which opens the plan's first
  problem
- once a problem has an entry, until every problem is solved:
  `Continue: <title>`, which opens the first unsolved problem and shows
  its title
- once every problem is solved: no button

A problem's progress entry decides its status icon. `n of m solved` counts
the plan's solved problems.

The topics are fixed (`challenge.topic.<key>`):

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
Below the header, it shows:

- `Playground`
- a one-line description (`playground.description`)
- `Import…`
- `New`

Below them is one row per Playground program, the last edited first. A row
opens its program. The row shows:

- the title
- the time of the last edit
- `Delete`

While there is no program, the page shows `playground.empty`.

The page's controls do this:

- `New` opens an empty program titled `playground.untitled`.
- `Import…` (`language.md`, Storage) adds the program of a file and opens
  that program, because a learner imports a file to work on it. When
  `migrate()` rejects the file, `Import…` adds nothing and shows
  `playground.importFailed`.
- `Delete` asks for confirmation in a dialog, then removes the program
  from storage.

A title that is empty or has only spaces gives the learner nothing to
recognize the program by. The application shows `playground.untitled` for
it in these places:

- the program's row
- the delete dialog
- the title of the browser tab (Pages and routes)
- the name of the file that `Export` writes (`language.md`, Storage,
  Export and import)

The title field shows the title as the learner typed it.

## Panel

The panel is the left part of a Problem page, a Playground program, and a
Module page. It has the page's tabs.

A control that acts on a whole section of a tab is on the row of the
section's heading (`docs/design/README.md`, Looks, Headings and lines).
For example: `Hints`, then `n of 3 shown` and `Show next hint`.

### Tabs

The panel's tabs depend on the page:

- a Problem page: `Problem`, `Result`, and `Python`
- a Playground program and a Module page: `Result` and `Python`

A page opens on its first tab. `Run` (`run.md`, Run bar, Starting a run),
`Submit` (`run.md`, Submission), and `Test` (`modules.md`, Cases) select
`Result`.

Nothing selects `Python` or returns to `Problem` automatically. Python
shown by default, or as a fragment per block, would teach syntax before
the learner understands the flow.

### Problem tab

The `Problem` tab shows, in order:

- the title, the difficulty, and the topic tags
- the problem's description, rendered as Markdown
- `Example`
- `Cases used by Submit`
- `Hints`, with `n of 3 shown` and `Show next hint`
- `Solution`, with `Show solution`

`Example` shows the inputs and the expected output of the first test, one
line per value. It writes an input as the input's chart node does
(`chart.md`, Input chart nodes), with the whole value (Values on one
line). For example: `Input n ← 15`.

When the output in `Example` has more than eight lines, `Example` shows
its first five and one line that counts the others, such as
`12 more lines`. That line says the count in words, as the folded segment
of the call stack does (`run.md`, Call stack).

`Cases used by Submit` shows the inputs of every test.

`Show next hint` reveals one hint per click, and `n of 3 shown` counts the
hints shown. The hints are in the `Problem` tab because a hint refers to
the description. A tab of their own would hide the description.

`Solution` offers the solution, because hiding it would send self-learners
elsewhere.

`Show solution` shows the solution in the canvas, read-only, in place of
the learner's chart. A flowchart with branches doesn't fit the 320 px
panel. Above the solution, a band shows `Solution`,
`Load into my program`, and `Back to my program`.

`Load into my program` replaces the program with the solution as one
undoable edit (`language.md`, Edits). The learner can then change what
they would otherwise only read.

`Compare with the solution` in an accepted submission (`run.md`,
Submission, Accepted) does what `Show solution` does.

`Run` and `Submit` act on the learner's program. While the solution is
shown, either one first returns the canvas to the learner's program. The
highlight, the marks, and the narration would otherwise be on a chart that
isn't running.

In run mode, `Show solution` and `Compare with the solution` are disabled,
because showing the solution would replace what the run bar drives. The
learner can show it after `Stop`.

The application renders a challenge's Markdown texts (`description`,
`hints`, and `takeaway`; `challenges.md`, Schema) in four forms:

- paragraphs separated by a blank line
- `` `code` ``
- `**bold**`
- `*italic*`

The application shows any other Markdown as written. It renders the four
forms as React elements and builds no HTML string, so nothing needs
sanitizing.

### Result tab

The `Result` tab shows one case. In run mode, it shows, from the top:

- the case selector, with `Submit` beside it on a Problem page (`run.md`,
  Submission)
- the narration (`run.md`, Narration), under the heading `Step`
- `Variables`: the variables of the shown frame (`run.md`, Call stack),
  one row each
- the verdict (`challenges.md`, Judging), over `Output`, the lines printed
  so far, and `Expected`

The case selector shows the same choice as the Input chart nodes
(`chart.md`, Input chart nodes). In run mode, the page disables it,
because another case would replace what the run bar drives.

The narration is above `Variables`, because it names the values that
`Variables` shows.

A row of `Variables` writes the variable with its value on one line,
whatever the value contains (Values on one line).

The row of a list, a dict, or an object starts with a toggle. The toggle
opens the value's items under the row, one line each:

- a list's item as `index: value`
- a dict's entry as `key: value`
- an object's attribute as `name: value`

A row is cut at the panel's edge (Values on one line), so the learner
opens it to read every item. An item that is itself a list, a dict, or an
object has a toggle of its own. The learner then opens a nested value one
level at a time.

A list or a dict with no items has no toggle, because there is nothing to
open.

A list of more than 100 items opens into ranges of its items instead of
one line per item. A range's line shows the indexes of its items, such as
`[0 … 99]`, and opens as a row does. One line per item was rejected,
because a list of thousands of items would push the rows under it and
`Output` out of sight.

A list of 101 to 10,000 items opens into ranges of 100 items. In a longer
list, the ranges are nested: each has up to 100 smaller ranges, down to
ranges of 100 items. An opened line of a list therefore never has more
than 100 lines under it.

An opened line stays open across steps, frames, and runs until the learner
closes it. The learner opens a line to follow its items during a run. A
line that closed at every run would have to be opened again.

The page identifies an opened line by its routine, its variable, and the
index or the key of each item that leads to it. An item's line therefore
stays open when its list grows into ranges. A range is identified by its
first index and the number of items in a full range, such as 100. The last
range therefore stays open when the list grows.

Opening another program closes every line.

A loop's variable has a row only while the run is inside its loop, from
the first take to the check that ends the loop. No statement elsewhere can
read the variable (`language.md`, Scope, Visibility). Keeping the row, as
Python keeps the variable, was rejected. The row would then show the value
of whichever loop of that name ran last.

Each step highlights the places that it read or wrote (`views.md`,
Highlight). For each place, it highlights the innermost line of
`Variables` that shows the place:

- the item's own line, while the rows around it are open
- otherwise, the innermost closed line around the item

A highlight moves no line and opens no row. Highlighting each value that
differs from the step before was rejected, because a step that only
compares items would then highlight nothing.

Assigning a variable highlights the variable's own row. Reading a variable
highlights nothing by itself, because it emits no event (`interpreter.md`,
Events, `read`).

In build mode, the tab shows the case selector with `Submit`, and `Output`
beside `Expected`. `Step` and `Variables` show only in run mode, as the
run bar's second row does (`run.md`, Run bar, Controls). Showing them in
build mode, empty or with `Run to see the values`, was rejected, because
before a run they have nothing to show.

When the case is one of the challenge's tests and expects `stdout`,
`Expected` is beside `Output`. The tab aligns the two line by line. Where
only one side has a line, the other side's cell is blank.

In run mode, until the run has ended, the tab sets apart the `Expected`
lines beyond the lines printed so far.

Each expected variable is a row that shows its value beside its expected
value. When the program never gave the variable a value, its value is
blank.

When the run ends on one of the challenge's tests, the tab shows that
test's verdict (`challenges.md`, Judging). Then it highlights the first
output row that differs, or else the first variable row that differs.

After a submission, the tab shows what `run.md`, Submission, states.

A Playground program has no case selector and no `Expected`.

### Python tab

The `Python` tab shows the emitted code with line numbers (`emitter.md`).
No other part of the page shows the Python file.

The tab's syntax highlighting marks keywords, strings, numbers, and
comments, and nothing else.

The code gives the inputs their values in the chosen case (`chart.md`,
Input chart nodes).

The tab's lines and the chart nodes are linked. A link from the lines
alone was rejected, because the learner also looks for a block's code from
the chart. The links are:

- Hovering a line outlines its chart node. Hovering a `def` line outlines
  its function's `Start` chart node.
- Hovering a block's chart node highlights its lines. Hovering a
  function's `Start` chart node highlights its `def` line.
- Selecting a block highlights its lines.
- Clicking a line selects its statement block. In a function's body, the
  click also shows that function's chart (`chart.md`, Charts and the path
  bar).
- Clicking a `def` line clears the selection (`chart.md`, Editing on the
  chart, Selection and keys) and shows its function's chart.
- In run mode, the line of the current statement is highlighted.

In run mode, the tab scrolls the current statement's line into view.
Otherwise, it scrolls the selected block's lines into view. It scrolls by
the least distance, when the statement or the selection changes and when
the tab opens. Leaving the tab where it is was rejected, because a
highlighted line out of view tells the learner nothing.

While the solution is shown (Problem tab), the tab shows the solution's
code, and its lines link to the solution's chart. The learner then reads
the solution as Python beside its chart. A click on a line selects
nothing, because the solution is read-only.

`Copy` and a `.py` download act on the shown file.

When the program uses modules, a file row switches among `main.py` and one
`<name>.py` per module (`emitter.md`). A module's file:

- in a program's tab: is read-only, has no links to the chart nodes, and
  has `Open module <name>` (`modules.md`, Operations)
- on a Module page: is the shown file, with every link to its chart nodes

## First launch

When the application finds no data in `localStorage`, it opens the first
problem of the first study plan. It finds no data when neither
`algoflow:progress` nor any `algoflow:program:*` key exists.
`algoflow:layout` doesn't count, because it records no work, and the
layout store writes it as soon as the panel is resized.

The application checks for data only when it loads at the Problems route.
The first problem stores nothing until the learner works on it. A check at
every visit would therefore send each click on `← Problems` straight back
to it.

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
name that hovering it shows. Lifting the finger then presses nothing. The
Material and Windows design guidelines also show a tooltip on a long
press.

A long press shows a button's name, or the help of a block menu entry
(`editor.md`, Block menu). Either one stays for 1.5 s after the finger
lifts.

The handle between the panel and the canvas accepts a touch anywhere in a
strip 44 px across, which is wider than the handle looks. Apple's Human
Interface Guidelines ask for touch targets of 44 pt.

Within those 44 px, a touch on a control goes to the control, not to the
handle. The control can be a button, with its whole press area (Buttons),
a field, or a chart node. The learner aims at the control that they see,
and the 44 px aren't drawn. Keeping every control out of the 44 px was
rejected, because the canvas scrolls its chart nodes under the handle.

## Buttons

Every button outside the chart takes presses across its press area, which
holds the whole button, by touch and by mouse. `chart.md` states the
chart's own targets.

No two buttons' press areas overlap.

## Messages

This section states the keys and the wording of the texts that report a
diagnostic, a parse error, or a runtime error.

Every diagnostic, parse, and runtime code has the key `error.<code>` in
`en.json`. The key's text accepts the code's params (`language.md`,
Validation; `parser.md`; `interpreter.md`, Errors).

A message, a `help` text, and an explanation say that a variable gets or
has a value, never that it is created. A variable has no form of its own
for its first value (`blocks.md`, Notation).

The message of `E_DECLARE_FIRST` says why the variable can lack a value.
It doesn't say what to do, because the learner can fix the program in two
ways:

- give the variable a value before the `if` or the loop
- give the variable a value on the path that leaves it without one

`Give {name} a value before the if or loop` was rejected, because it hid
an `else` that the learner had forgotten.

## Catalogs

A catalog contains, for one locale, the strings that the application
writes in the learner's language. All strings are in `src/i18n/en.json`
and `src/i18n/ja.json`.

A namespace contains the texts of one part of the screen. `challenge.*`,
`block.*`, and `error.*` instead contain the texts of one kind of data,
wherever the texts show. The namespaces are:

- `app.*`: what every page shares: the header, the title of the browser
  tab, Help (Help and `⋯`), and the notice for a narrow window
- `problems.*`: the Problems page
- `problem.*`: the Problem page: its top bar and `⋯`, which a Playground
  program shares, its panel, the `Problem` tab, and the band of
  `Show solution`
- `playground.*`: the Playground page, and the parts of a Playground
  program's top bar that a Problem page's doesn't have (Pages and routes)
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

When several parts show a text for the same thing, the text has one key.
The key is in the namespace of the part whose statement defines the thing.
For example: the narration repeats an edge's label from `chart.*`.

The texts of one control or field are the leaves of one key, with these
names:

- `label`: its name, shown or read aloud
- `text`: what it shows besides its name
- `help`: a sentence that explains it
- `hint`: what it shows while it is empty

For example: `chart.zoomReset.label` is `Zoom to 100 %`, and
`chart.zoomReset.text` is `{n}%`.

A control or a field with no text but its label has one key, such as
`chart.path`, and no leaves. A button that shows only an icon has such a
label, and a screen reader reads it.

A key for the texts of a section, a band, or a dialog names each text for
what it is. For example: `problem.solution.load` is the band's
`Load into my program`.

A control's symbol and a mark are icons of `lucide-react`, and no catalog
text contains them. The block editor and the primitives draw their icons
with it too. A symbol in a text would come from a fallback font, which
draws it differently on each system (`docs/design/README.md`, Looks,
Typefaces).

Where the spec writes `✓`, `✗`, or `•`, these draw an icon (`run.md`, Path
and marks; Submission):

- the status icon of a problem's row
- the mark of a diamond
- the mark of a comparison
- a case's verdict
- a case's chip

A label with an arrow, such as `Next problem →`, keeps the arrow in its
text, because the page's typefaces draw `←`, `→`, and `↔`.

A change adds a key together with the code that renders it. The writer
then words the key once the UI exists, and no translator is asked for an
unused string.

### The key check

`pnpm check` compares the keys that the code names with the keys of the
catalogs. It fails on each of these:

- a `t()` call in `src/` whose first argument is a string literal that
  isn't a key of `en.json`
- a key of `en.json` that no scanned file names
- a key that one locale has and the other doesn't
- a scanned file that `oxc-parser` rejects

The check scans the files of `src/` except `*.d.ts` files and test files,
because test files call `t()` with unknown keys on purpose.

The check reads each file with `oxc-parser`, so it doesn't read comments.
A pattern over the text was rejected. It can't tell a comment from code,
or read a template literal that spans lines or nests another.

A call counts only when its callee is the name `t`. For example: `at(` and
`obj.t(` don't count.

A string literal names a key when the whole literal is the key, wherever
the literal is. A template literal with no placeholder does the same. For
example, the literal is a `t()` argument, a branch of a ternary, a value
of a map, or a narration's `key`.

A template literal with a placeholder names every key that its text
matches, when the literal is one of these:

- `t()`'s first argument itself
- a branch of a conditional or logical expression in that argument

Each placeholder stands for one segment: a run of characters other than
`.`. For example: `` t(`challenge.topic.${topic}`) `` names every
`challenge.topic.*` key.

A template literal with a placeholder names no key when one of these is
true:

- It isn't in either of those two places. For example: a storage key's
  `${prefix}${id}`.
- It begins with the placeholder, because it would then match every key.
- A cast to `MessageKey` follows it. TypeScript then doesn't check what it
  yields, and its pattern would match a whole namespace.

TypeScript, not the check, checks a template literal that is passed to
`t()` without a cast. Such a literal yields only keys of `MessageKey`.

The check names the keys built from data with the functions that build
them:

- `block.<key>.<part>` (`blockKey`), under `blockPrefix(key)` for each key
  that the registry has
- `error.<code>` (`errorKey`), for each code of `ERROR_CODES`

The check reports the keys of a removed block definition. It doesn't
report a key left behind in two cases:

- A template literal remains, but the values of its placeholder no longer
  include the key's segment. Those values are a type, and the check can't
  read a type without the type checker.
- A registered block definition loses a named value list entry or a slot's
  name. To name a block definition's keys one by one, the check would need
  a copy of `blocks.md`, Catalog keys.

### Japanese

The Japanese locale writes a label, a value list entry, and a button in
plain form or as a noun, as a command is named. For example:
`block.binop.mod.label` and `editor.duplicate`. It writes `help` texts,
explanations, messages, and the narration in polite form, because they
speak to the learner.

A `help` text gives a term's technical word in parentheses. For example:
it gives the loanword for "loop" beside the Japanese word.

`src/i18n/glossary.json` lists, for each term:

- the English term
- the Japanese word that the Japanese texts use for it
- the technical word that a `help` text gives in parentheses, where the
  term has one
- the words to avoid for it

The writer and the reviewer of every Japanese text use this one list. A
learner can't tell whether two words mean one thing or two, and the
instructor teaches with the words that the screens use.

A term's Japanese word and its technical word are its glossary words.

`pnpm check` fails on a text of `ja.json` that contains an avoided word,
and it names the key and the word. It doesn't look for a missing glossary
word, because a natural Japanese sentence often leaves a term out.

The check compares the words after Unicode NFKC normalization, so it finds
a half-width katakana word too.

`pnpm check` also fails on a glossary that does one of these:

- lists a term twice
- gives one glossary word to two terms
- avoids a word that is a glossary word or part of one. Japanese has no
  spaces between words, so the check finds an avoided word inside a longer
  one.

When a text fails although its word is right, the writer rewords the text
or removes the word from the avoided words. The glossary exempts no key
and no file, because an exemption goes stale when the text changes.

### `t()`

`t(key, params?)` accepts only keys of `en.json`. Their type,
`MessageKey`, is derived from the file. `t()` does three things:

- It replaces `{name}` placeholders from `params`.
- It falls back from the current locale to `en`.
- It returns the key itself when no text exists.

### Changing the language

On a change of language, the application rebuilds the part of the page
below the header, keyed by the locale. Every component and memo there is
then made in the new language. These were rejected:

- a reload, because it shows a blank page and moves the keyboard focus off
  the switch
- a re-render in place, because every memo whose result contains text
  would then have to list the language

The application renders the header again in place, so the switch keeps the
keyboard focus.

The rebuilding doesn't reach three places, so each has a rule of its own:

- The header memoizes no text.
- A module-level cache of text keeps one entry per locale. For example:
  the value list's entries.
- A store holds keys and codes, not texts.

A title that the application gives a program is the learner's data, and it
keeps its language. Such a title is `playground.untitled`, or the
problem's title that `Open in Playground` gives.

`<html lang>` is the current locale. A screen reader then reads a text in
its language, and the browser chooses fonts for that language.

## Values on one line

A value written on one line is written as a block's notation writes it.
Such a value stands in an Input chart node, a case label, the case menu,
`Example`, the narration, a `Result` row, and `Variables`. The forms are:

- a number as Python's `str()` writes it: `3`, `2.0`
- `True`, `False`, `None`
- a text in double quotes: `"Fizz"`
- a list as `[1, "a"]`
- a dict as `{"a": 1, 3: 2}`
- an object as its class name and its attributes:
  `Node(val=1, next=Node(...))`

Each of these places except the narration writes a variable and its value
as an assignment does. For example: `n ← 15`. The narration states them in
a sentence (`run.md`, Narration).

The items of a list and of a dict are written by the same rule and
separated by `, `.

A text is written as the emitter writes a text literal, its escapes
included (`emitter.md`, Literals). A text with a line break therefore
stays on one line, and a quote inside a text doesn't hide where the text
ends. Python's `repr()` was rejected, because it writes single quotes,
which the chart and a value line don't write. For example:
`"say \"hi\"\n"`.

An object is written as its class name and its attributes in their order,
each as `name=value`. An object inside its attributes is written as that
object's class name and `(...)`. The value then stays short, and a chain
of objects that refer to each other still ends. Python's own form, such as
`<__main__.Node object at 0x7f3a>`, was rejected, because it shows no
attribute.

Every place that writes a value on one line keeps each space of a text. A
text with two spaces in a row then reads the same in each place.

Every place writes the whole value, with every item of a list, up to 300
characters:

- `Example`, `Cases used by Submit`, the narration, and a `Result` row
  wrap a value that doesn't fit on one line.
- An Input chart node grows with its value, as a chart node grows with its
  text.
- A row of `Variables`, the case selector, the case menu, and a case's
  chip stay one line each. They cut a longer value at their edge. A
  wrapped row of `Variables` would move the rows under it when its value
  grew or shrank.

A cut value ends in `…` and its closing `]`, `}`, `"`, or `)`. The line
then still shows where the value ends, and that `…` stands for the rest of
it. For example: `is_prime ← [False, False, True…]`.

Every place cuts a value of more than 300 characters after its 300th
character the same way. A list can have 1,000,000 items (`language.md`,
Semantics, Ranges), and writing it whole blocks the page for seconds at
each step that shows it. The widest panel, half of a 3840 px viewport,
shows about 230 characters on one line. A row of `Variables` is therefore
cut at the panel's edge before this cut shows. With a limit of 1,000
characters, one value in the narration would fill about 30 lines of the
panel.

These were rejected:

- a list's first six items and `...`, as Python's `reprlib.repr()` writes
  it, because the line would then hide items that fit
- a summary such as `length 25`, because the first items tell a learner
  which case a value is

A case label of several values cuts its longest values first, each to the
same length. It keeps every value's name. A cut at the label's end alone
would hide the later values, and one of them can be what tells two cases
apart. For example: `nums ← [4, 9, 2…], target ← 7`.

The variables of a case label and of the case menu are separated by `, `
in every locale, as items are (`blocks.md`, Notation). For example:
`a ← 3, b ← 9`.

`Output` shows what `print` printed, as Python's `str()` writes it.

## Verification

The end-to-end suite draws its screenshots in each locale. It draws one of
each of these screen states:

- Problems, the first launch, Build, Solution, and the Python tab
- Run, Run inside a function, Wrong Answer, and Accepted
- Playground, a Playground program, Modules, and Module
- in build mode, a branch whose condition has `and` and `or`
- that branch's answer, where a comparison decides it and where a
  comparison is never checked
- a chart node with the mark of a diagnostic
- `Variables` with each variable on one row
- `Variables` with a row cut at the panel's edge
- `Variables` with a list's row open
- `Variables` with a long list opened into ranges
- `Variables` with what a step read and wrote highlighted, on an open row,
  a closed row, and a row cut at the panel's edge

It draws one of each state of a part that opens over the canvas:

- the block menu
- the block menu with the program's own functions
- the Input chart node's menu
- the block editor while it shows a diagnostic's message
- the block editor while it names a variable
- the block editor where a value is expected
- the block editor while a value is typed
- the block editor after a number, after a list, and after a check
- the block editor while it sets an item
- the block editor on a loop inside a loop

It draws one per view (`views.md`): the views chosen by value, the object
graph, and the views that a learner switches to.

The suite also switches the language on each page that has the switch. It
then draws that page and each screen state that has a screenshot. It
checks that every text except a program's title is the same as when the
page loads in the chosen language.

A run of the suite that updates snapshots writes the screenshots to
`e2e/screenshots/`. `pnpm screenshots` is such a run, because it passes
`--update-snapshots`. Every other run writes them under `test-results/`.
Text antialiasing differs between runs, so redrawing the tracked files on
every run would leave changes to discard.

CI compares each screenshot with its baseline.
