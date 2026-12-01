# Chart

A chart is the flowchart of one routine. The application lays it out
from the `Program`, the canvas shows it, and the learner builds the
program on it. This file states which chart the canvas shows and how the
path bar names it, the Input chart nodes, the shape of every chart node,
how the learner edits on the chart, zoom and the run's highlight, and
the verification.

## Charts and the path bar

The canvas shows one chart or attribute table, and the path bar below it
lists every chart and attribute table and shows the path to the one
shown.

The application lays each chart out top-down as a flowchart, and it
positions every chart node and routes every edge, so nothing is placed by
hand. Sentence blocks were rejected, because they keep branches as
indented text and never show two paths. A free graph of chart nodes was
rejected too, because it makes the learner draw edges and loops by hand
and doesn't fit a structured `Program`.

### One chart at a time

The canvas shows one chart or attribute table at a time: the chart of
`main`, the chart of one function, or the attribute table of one class
(`blocks.md`, Classes). It shows one, because all charts side by side
don't fit legibly in 960 px.

The main chart shows, in order:

- the `Start` terminal
- one Input chart node per input, on a Problem page only (Input chart
  nodes)
- the statements of `main`
- the `End` terminal

A function chart shows `Start name(params)`, its body, and `End`.

The chart runs from top to bottom, and its edges carry arrowheads. A
`Return` chart node's edge leads to `End`.

### Functions and classes

Clicking `Start name(params)` opens the function's editor, which holds:

- the name
- the ordered parameters, with controls that add and remove one
- `Delete function`
- `Move to module…` (`modules.md`, Operations)
- the function's diagnostics (Editing on the chart, Diagnostics)

The `Start` terminal is the function's signature, so its editor holds
the function's own operations, and the path bar only navigates.

A class's attribute table carries in its header:

- the same name field
- `Delete class`
- `Move to module…`

A `Make a function` command on a selection was rejected, because
extracting statements needs parameter and return inference and a
multi-select, while building an empty function and choosing its
parameters is where a beginner learns what a parameter is.

### The path bar

The path bar is always present. Hiding it while `main` is the only
chart was rejected, because it would take the `▾` list, with
`Add function`, off the page.

The path bar stands at the left of the bar below the chart (`pages.md`,
Page layout), because the run bar takes the chart's top right (`run.md`,
Run bar).

The path bar holds two things:

- a `▾` button, which lists `main`, every function, and every class of
  the program, then `Add function` and `Add class`
- the path, with one segment per chart or attribute table. A segment
  reads `main`, `name(params)` for a function, or the class name.

Each listed chart or attribute table that holds a diagnostic and isn't
shown carries a red dot, and so does the button while such a chart or
attribute table exists.

In build mode, the path is the trail of `Open <name>` (`editor.md`, Block
editor):

- `Open <name>` appends a segment
- clicking an earlier segment returns to that chart or attribute table
  with the opened call block selected
- choosing from `▾` resets the path to that one chart or attribute table

`run.md`, Call stack, states the path in run mode.

Tabs for `main`, functions, and classes were rejected, because a flat
list shows no calls, overflows at twenty entries, and would need a
call-stack strip beside it in run mode, whereas one path states the
position in build mode and in run mode.

## Input chart nodes

An Input chart node shows one input with its value. For example:
`Input n ← 15`. The Input chart nodes are where the learner chooses the
case. Clicking an Input chart node opens a menu of the problem's cases.
For example: `n ← 15`, `n ← 1`, and so on. A test-case panel under the
chart was rejected, because it would be a second copy of the Input
chart node, and choosing a case on the chart node is the same action as
reading it.

Choosing a case from the menu sets every Input chart node to that case's
values and the case selector (`pages.md`, Panel, Result tab) to that
case, and the next run uses those values.

An Input chart node opens its menu only in build mode.

## Shapes

A chart node is a figure that the chart draws and joins to others with
edges.

A generated chart node is one of the three chart nodes that the chart
draws for a `counted` loop's init, check, and update (`blocks.md`, Chart
form).

A chart node has one of five shapes:

- `terminal`: `Start` and `End`
- `input`: an Input chart node
- `junction`: a point where edges join
- `box` or `diamond`: a statement block or a generated chart node

No chart node's text comes from a catalog. `Start`, `End`, the `Input`
of an Input chart node, and a diamond's `?` are the same in every
locale, as a notation is, and a caption is the learner's own text
(`editor.md`, Captions). Translating `Start`, `End`, and `Input` was
rejected, because a chart node would then hold the learner's language
beside the notation, in two typefaces (`pages.md`, Typefaces).

A statement block's chart nodes take their shapes from its block
definition's `chart` field (`blocks.md`, Chart form):

| `chart`  | Rendering                                                                                                                                                                                                                 |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| absent   | a rounded box with the block's notation (`blocks.md`, Notation)                                                                                                                                                           |
| `branch` | a diamond with the condition; the `yes` region to the right joined by a `Yes` edge, the `no` region below joined by a `No` edge, both merging below; an empty `no` region is a bare `No` edge                            |
| `checked`| a diamond with the condition; `Yes` leads down into the body, whose last chart node returns by a back edge to the loop's top, a junction above the diamond; `No` leads on past the loop                                                        |
| `counted`| three generated chart nodes around the body: `i ← start`, the diamond `i < stop?`, and `i ← i + 1` (texts of the block definition's `counted`, `blocks.md`, Chart form), drawn gray; the body and the back edge as for `checked` |
| `jump`   | a box with the notation whose edge leaves by the right and runs down a lane inside the extent of the innermost loop around it, in place of an edge to the next chart node: for `exit` past the loop, joining its `No` lane; for `next` into its next pass, at the update chart node of a `counted` loop and at the start of the back edge of a `checked` loop; the edge carries the connector after it (Editing on the chart); outside every loop, a box as for an absent `chart` |

The owner of a block or a function is the statement block or function that
stands for it on a chart: a statement block and a function are their own
owners, and an expression's owner is the statement block that holds it.

A chart node carries the `NodeId` of its owner:

- a generated chart node: its loop block
- any other box or diamond: the statement block that it draws
- a junction: the branch or loop block whose edges it joins
- a function chart's `Start` terminal: the function
- `main`'s `Start` terminal, an `End` terminal, or an Input chart node: no
  owner

### Loops

Init, check, body, and update are the order in which a `for` runs, and
`while` runs the same way without the init and the update, so the
chart draws every loop alike. The `counted` form draws a `for` in that
order. The loop-limit pair of JIS X 0121 and ISO 5807, the counted
loop of Japanese textbooks and the FE exam, was rejected, and so was a
dashed container, because both hide the check.

The check reads `i < stop?` and shows the bound as the learner wrote
it, as the emitted `range` does. An inclusive `Repeat i from 1 to n`
and a display-only `Is i <= n?` were rejected, because they would mix
`<` and `<=` across loops.

### Jumps and `Return`

The chart draws a `jump`'s edge to where it jumps, because an edge to
the next chart node would be a path the run never takes, and a learner
reading the chart would follow it, while a chart node with no edge
wouldn't say where control goes.

Each block definition declares its jump, because the chart never
branches on a block's type (`blocks.md`, The block definition).

A block with `requires: "function"` has no edge to the next chart node:
its edge runs to `End` along one vertical line on the right, and carries
the connector after it.

### Diamonds

The text of a `branch` or `checked` diamond is its condition as the
chart writes it (`blocks.md`, Notation), followed by `?`. For example:
`i < n + 1?`, `i % 15 == 0?`. A block with a caption shows its caption
instead (`editor.md`, Captions). A
condition template writes a condition in words. For example:
`is divisible by`, `equals`.
Condition templates were rejected, because they name only the
conditions they list, and they would write a condition in words beside
the notation that every other chart node uses, while the condition
followed by `?`, with no `Is` in front, reads the same in every language.

A diamond is 1.4 times as wide as its text. When its text is wider
than 150 px, the chart draws it on two lines. The chart splits the
text only at a space, and a space inside a variable is never a split
point, so a text without a split point stays on one line. The chart
splits the text where the longer line is shortest, because that split
keeps the diamond near the width of the boxes around it.

## Editing on the chart

The learner builds the program on the chart: inserts a block at a
connector, selects a block, drags it, and reads its diagnostics.

### Connectors

A `+` connector sits on every edge:

- before the first chart node and after the last chart node of every
  region
- between chart nodes
- on an empty `Yes`, `No`, or body region

Clicking a connector opens the block menu (`editor.md`, Block menu) and
inserts the chosen block at that edge. A palette was rejected, because
it makes a beginner survey a vocabulary before writing, while a `+`
where the block goes keeps attention on the chart.

While `main` has no statement, its one connector carries the label
`Add your first block` beside it, clear of the edge.

No edge and no connector follow a branch whose regions all end in a
`Return` or a jump, because nothing flows on after it.

### Selection and keys

A click on a chart node whose owner is a statement block (Shapes) selects
that block. These keys work on the selection:

- Delete and Backspace remove it while its editor is closed, and a
  compound statement goes with its regions (`editor.md`, Block editor)
- Ctrl/Cmd+D duplicates it
- Esc closes the editor and clears the selection

Delete removing the block while Backspace doesn't was rejected, because a
Mac laptop has no separate Delete key.

The selection holds a statement block only, never a function, and only
`Delete function` in the function's editor removes a function (Charts and
the path bar, Functions and classes). Selecting a function was rejected,
because Delete and Backspace would then either do nothing to it or remove
at one key press a definition whose calls stay on other charts.

Generated chart nodes can't be selected on their own: clicking one
selects the loop block, whose editor holds the variable and the bounds.
The slots drawn on a generated chart node are the loop's slots, so
clicking the start value on `i ← 0` opens the loop's editor on that slot
(`editor.md`, Block editor). The slots are the loop's, because then one
rule, that clicking a slot opens the editor on it, leads from `i ← 0`
to the start value, where beginners most often go wrong.

### Dragging

The learner may drag a block onto a `+` connector, within or across
regions, as one edit. The chart refuses a drop that produces
`E_BREAK_OUTSIDE` or `E_RETURN_OUTSIDE`, with a tooltip that holds that
message (`pages.md`, Messages). The connectors inside the dragged block
accept no drop and show no message, because nothing a learner could
change makes that drop valid.

### Diagnostics

A chart node with a diagnostic shows a red dot. Hovering the chart node
shows the message and, when `fix` is set, a button that applies the fix.
Its owner's editor shows the same message and button at its top.

A chart node shows no dot, and its owner's editor no message at its top,
for a diagnostic of what the learner hasn't finished, because a block
drawn red while it is built would report an error before the learner had
finished its value. What the learner hasn't finished is:

- a draft, an empty slot included (`language.md`, Expressions, Drafts)
- every diagnostic of a block while a field of its lines has the
  keyboard (`editor.md`, Block editor)

`Run` and `Submit` report both (`run.md`, Run bar, Starting a run). A
draft's message then shows on its editor's explanation line (`editor.md`,
Value line, Drafts).

A function's diagnostic shows on that function's `Start` chart node, and
the function's editor shows its message. For example: `E_DUPLICATE_NAME`
for two parameters of one name.

## Zoom and highlight

The chart fits its width to the canvas, and the learner zooms it. The
chart highlights the statement of the step, or of the error.

The chart fits its width on open, at 100 % at most, and scrolls
vertically. Fitting never enlarges the chart, because a chart of three
chart nodes fitted to 960 px would draw its text larger than anything
else on the page.

The zoom's controls, at the right of the bar below the chart, apart
from the run bar that takes the chart's top right (`run.md`, Run bar):

- `−` and `+` zoom the chart by a factor of 1.25 per click, between
  25 % and 200 %
- `100%` shows the current scale, and clicking it resets the scale to
  100 %

The chart highlights the chart node of the owner of the `nodeId` of the
step's event (Shapes; `run.md`, Path and marks), because an expression
has no chart node of its own. On an error, the chart highlights the chart
node of the failing block's owner (`run.md`, Errors).

## Verification

A test lays out every challenge solution and checks that no two chart
nodes overlap and that the solution's loops and branches take the shapes
that Shapes states.
