# Chart

A chart is the flowchart of one routine. The application lays it out
from the routine's flow graph (`language.md`, Flow graph), the canvas
shows it, and the learner builds the program on it. This file states which chart the canvas shows and how the
path bar names it, the Input chart nodes, the shape of every chart node,
how the learner edits on the chart, zoom, scrolling, and the run's
highlight, and the verification.

## Charts and the path bar

The canvas shows one chart or attribute table, and the path bar below it
lists every chart and attribute table and shows the path to the one
shown.

The application lays each chart out top-down as a flowchart, region by
region of the routine's flow graph, and it positions every chart node and
routes every edge, so nothing is placed by hand. Sentence blocks were rejected, because they keep branches as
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
edges. The chart draws each chart node of the flow graph and each edge
between them (`language.md`, Flow graph).

`layout()` places each chart node as a `PlacedNode`, which holds the
chart node with its place and its text. The laid-out node has a name of
its own, because `ChartNode` names the graph's chart node, and one name
for both would mean two things.

A chart node has one of five shapes:

- `terminal`: `Start` and `End`
- `input`: an Input chart node
- `junction`: a point where edges join
- `box` or `diamond`: a statement block's box or diamond, or a loop's
  take or check

No chart node's text comes from a catalog. `Start`, `End`, and the
`Input` of an Input chart node are the same in every locale, as a
notation is, and a caption is the learner's own text
(`editor.md`, Captions). Translating `Start`, `End`, and `Input` was
rejected, because a chart node would then hold the learner's language
beside the notation, in two typefaces (`pages.md`, Typefaces).

A statement block's chart nodes take their shapes from its block
definition's `flow` (`blocks.md`, Flow):

| `flow`   | Rendering |
| -------- | --------- |
| absent   | a rounded box with the block's notation (`blocks.md`, Notation) |
| `branch` | a diamond with its condition on its right (Shapes, Diamonds); `Yes` leads straight down into the `yes` region, and `No` leaves the diamond's right corner and turns down into the `no` region, both regions starting on one row and merging below (Shapes, Branches); an empty region is a bare edge |
| `loop`   | a diamond with its condition on its right (Shapes, Diamonds); `Yes` leads down into the body, whose last chart node returns by a back edge to the loop's top, a junction above the diamond; `No` leads on past the loop |
| `each`   | the check, a diamond with its text on its right (Shapes, Loops), and below it the take, a rounded box; `Yes` leads down from the check to the take, the take leads into the body, and the body and the back edge are as for `loop` |
| `jump`   | a box with the notation whose edge leaves by the right, in place of an edge to the next chart node: for `exit` and `next`, down a lane inside the extent of the innermost loop around it, past the loop and joining its `No` lane for `exit`, and into the start of the loop's back edge for `next`; for `end`, to `End` (Shapes, Jumps and `Return`); the edge carries no connector (Editing on the chart, Connectors); for `exit` and `next` outside every loop, a box as for an absent `flow` |

A chart node carries its `block`, the node id of the block it belongs to
(`language.md`, Flow graph):

- a box or a diamond: the statement block that it draws, a loop's check
  and take included
- a junction: the branch or loop block whose edges it joins
- a function chart's `Start` terminal: the function
- `main`'s `Start` terminal, an `End` terminal, or an Input chart node:
  none

### Loops

A loop over values takes each of its values in turn, as Python's `for`
does. The chart draws it as its check, a diamond that asks whether a
value is left, and its take, a box that stores that value in the loop's
variable, above its body (`blocks.md`, Flow). For example: the check
`next in range(1, n + 1)` and the take `i ← next`. A run visits both at
every pass, and the visit of the check that ends the loop answers `No`
(`run.md`, Path and marks). `while` draws the same diamond with its
condition and no take. So every loop is a diamond, its body, and a back
edge to the loop's top. These were rejected:

- an init, a check, and an update, as a counting loop, because Python's
  `for` takes the next value whatever its body stored, so the update and
  the check that ends the loop would be chart nodes that the run never
  visits
- one diamond that asks and stores, such as `i in range(1, n + 1)`,
  because `in` there would read as the membership test that it is
  everywhere else in the notation, and a diamond would change a variable
- the values alone in the check, such as `range(1, n + 1)`, because the
  diamond would then not say what it asks
- the loop-limit pair of JIS X 0121 and ISO 5807, the counted loop of
  Japanese textbooks and the FE exam, and a dashed container, because
  both hide the check

The check writes the values as Python writes them, such as
`range(1, n + 1)`, so it leaves out the stop as the `Python` tab does.
An inclusive `Repeat i from 1 to n` was rejected, because the chart would
then write a bound that the `Python` tab doesn't.

### Jumps and `Return`

The chart draws a `jump`'s edge to where it jumps, because an edge to
the next chart node would be a path the run never takes, and a learner
reading the chart would follow it, while a chart node with no edge
wouldn't say where control goes.

Each block definition declares its jump, because the chart never
branches on a block's type (`blocks.md`, The block definition).

A `jump` to `end`, such as `Return`, has no edge to the next chart
node: its edge runs to `End` along one vertical line on the right.

### Diamonds

Every diamond, a loop's check included, is 48 px wide and 34 px high,
whatever its condition. A
diamond sized to its text was rejected, because a long condition then
widens the diamond and moves every edge around it, while the diamond
still holds two lines at most.

The text of a diamond is its condition as the chart writes it
(`blocks.md`, Notation), without `?`, because the diamond shows that the
row asks a question, and a `?` after the condition reads as part of the
code. For example: `next in range(1, n + 1)`, `i % 15 == 0`.

The narration keeps the question and its answer (`run.md`, Narration,
Conditions). A block with a caption shows its caption instead
(`editor.md`, Captions).

A condition template writes a condition in words. For example:
`is divisible by`, `equals`. Condition templates were rejected, because
they name only the conditions they list, and they would write a
condition in words beside the notation that every other chart node uses,
while the condition as code reads the same in every language.

A diamond's condition stands on the diamond's right, 12 px from its
right corner, above the `No` edge that leaves that corner, with its last
line's baseline 12 px above the edge. Right of the condition is a column
16 px wide for the marks of its comparisons (`run.md`, Path and marks, A
comparison's mark), 16 px from the condition's longest line. The column
is kept in build mode too, so nothing moves when a run starts. These
were rejected:

- the condition on the diamond's left, because in a chain each inner
  check's condition then stands between the outer `Yes` region and the
  inner diamond, and widens the chart by the condition's length at every
  check
- the condition on the `Yes` edge, as UML's activity diagrams write a
  guard, because the edge would then grow with the condition's length
- the conditions in a lane apart from the chart with a number on each
  diamond, because the learner would then match each number to its
  condition
- the condition inside a box with a small diamond beside it, because the
  diamond is the shape that marks a decision in every flowchart the
  learner meets

The chart writes each operand of the condition's `and` and `or` on its
own line, from left to right, with the operator at the start of its
line, all lines at one left edge, 20 px apart. An operand that is itself `and` or `or` is split the same way. An
operator inside parentheses or a call isn't a split point. A condition
without `and` and `or` stays on one line, and so do a caption and a
draft. These were rejected:

- a split at any space where the longer line is shortest, because it can
  break a comparison in two, as in `year % 4 == 0 and year % ` and
  `100 != 0 or year % 400 == 0`
- an indent that shows which operands `and` binds, because that is a
  notation that the `Python` tab doesn't write, and an indent in Python
  marks a block

### Branches

Every branch splits at its diamond: `Yes` leads straight down from the
diamond's bottom corner, and `No` leaves its right corner, runs right,
and turns down. Both regions start on one row, the row where the `Yes`
edge ends, whatever they hold, and merge below, because the two regions
are alternatives of one decision. These were rejected:

- a `yes` region to the right of the whole `no` column, because it draws
  the first check's result farthest from it, beside the next check, and
  widens the chart by one column per check
- a fork on a bar below the diamond, `Yes` to the left and `No` to the
  right, because the branch then splits on a line below the decision
  instead of at the diamond

The `No` edge turns down where it leaves 24 px between the `yes` region
and the `no` region, each taken as a column as wide as its widest part,
because the `no` region's chart nodes stand centered on the edge. The
24 px are the length of an edge without a connector. Two
columns keep the 24 px even where their chart nodes stand on different
rows, so a column never reads as part of its neighbor. Measuring only
the chart nodes that share a row was rejected, because it packs a
chain's results so closely that two columns seem to touch.

A loop's `No` edge turns down where it leaves 40 px clear of everything
below the diamond's row that it passes: the body and the take, their
chart nodes, conditions, marks, lanes, and the `Yes` and `No` beside
those lanes. So an inner loop's `No` keeps 40 px from the outer `No`
edge.

A diamond's own condition stands above its `No` edge, so it doesn't move
the turn. Turning down past the condition and its marks' column was
rejected, because the edge then grows with the condition, and a long
condition draws a long edge that leads nowhere sooner.

A jump that leaves the `yes` region adds a lane between the regions for
its edge. For example: a `Return`, or a `break` of a loop around the
branch.

The regions merge on a junction below the diamond, 48 px below the lower
region's last chart node.

A chain is a branch whose `no` region holds exactly one statement, and
that statement's `flow` is `branch`. This is the `else` that Python
writes as `elif`. The chart has one branch block, and a chain needs no
rule of its own: the inner branch stands at the top of the outer `no`
region, so the checks step down to the right in the order Python checks
them, each with its result right below it. These were rejected:

- each check with its `yes` region on its own row, to its right, because
  the learner's eye goes right to the result and back left to the next
  check, and a two-way branch then looks different from a chain
- the checks in one row joined by `No` edges, because each check's
  condition then stands on the `No` edge that comes into its diamond, and
  reads as the label of that edge
- one column per clause, `if`, each `elif`, and `else`, under one bar,
  because the columns then look like alternatives checked at once, while
  Python checks them in order and stops at the first that holds
- the chain's regions on one shared row below its last check, because
  each earlier result then moves far down from its own check on a long
  `Yes` edge

### Edges

An edge with a connector (Editing on the chart, Connectors) is 48 px,
the 24 px connector with line above and below it. An edge without a
connector is 24 px, the line alone, as from `Start` to the first Input
chart node, and from a loop's check to its take, where no statement can
stand. The line from the chart node above a loop down to the loop's
diamond carries a connector, so it is 48 px. The loop's top is on that
line, 14 px above the diamond. A branch's `Yes` edge and the edge from a
region's last chart node to its merge each carry a connector, so each is
48 px. When one region ends higher than the other, the edge from its
last chart node runs on down to the merge's row, with its connector
where a 48 px edge has it.

The edge into a diamond whose condition has more than one line is
longer: its connector stays where it stands on any edge, and the line
below the connector grows by 20 px, the pitch of one line, for each line
past the first, so the condition's first line stays clear of the chart
node above. When a region of a branch starts with such a diamond, both
of the branch's edges grow by that length, so both regions still start
on one row.

An edge ends in an arrowhead where it reaches a chart node or a loop's
top from its back edge. An edge that reaches any other junction has no
arrowhead, because the edge goes on through the junction.

The chart draws a junction as a dot where two or more edges reach it,
such as a merge that both regions reach or a loop's top that a back edge
reaches. A dot on every junction was rejected, because a junction that
one edge reaches joins nothing, and its dot would mark a join that no run
makes.

`Yes` and `No` stand 18 px right of their edge, beside its connector. A
check's `Yes`, whose edge to the take has no connector, stands 18 px
right of the edge, at its middle. A
loop's `No`, whose edge has no connector before it leaves the loop,
stands 18 px right of the part of its edge that runs down, on the row of
the loop's `Yes`, so the two answers of a diamond read on one row.

The chart's canvas is `--muted`. An edge and its arrowhead are 1 px
`--foreground` at 15%, and the taken path stays `--taken` at 2 px. A
chart node is `--background` with a 1 px ring in the edges' color,
because a `--border` ring is too faint on the `--muted` canvas.

On the taken path a chart node's ring is `--taken` at 1.5 px, and the
current chart node's ring is `--selection` at 2 px.

## Editing on the chart

The learner builds the program on the chart: inserts a block at a
connector, selects a block, drags it, and reads its diagnostics.

### Connectors

A `+` connector sits on every edge:

- before the first chart node and after the last chart node of every
  region
- between chart nodes
- on an empty `Yes`, `No`, or body region

A connector is a 24 px circle in `--background` with a 1 px ring in
the edges' color and a plus in `--foreground` at 75%, centered on the
straight part of its edge, the arrowhead left out, and touching the
edge. A branch's `No` connector stands on the row of its `Yes`
connector, on the part of the `No` edge that runs down.

Clicking a connector opens the block menu (`editor.md`, Block menu) and
inserts the chosen block at that edge. A palette was rejected, because it
makes a beginner survey a vocabulary before writing, while a `+` where
the block goes keeps attention on the chart.

On a touch screen, a connector takes taps 44 px across at 100 %, because
Apple's Human Interface Guidelines ask for touch targets of 44 pt. The
chart draws the connector smaller.

The width that takes taps scales with the chart, so it is 11 px at 25 %.
A width of 44 px there would cover the next connector, about 22 px away.

While `main` has no statement, its one connector carries the label
`Add your first block` beside it, clear of the edge.

No connector follows a `Return` or a jump, and no edge and no connector
follow a branch whose regions all end in one, because nothing flows on
after it. A connector
on a jump's edge was rejected, because it would offer a place that the
run never reaches, drawn on a path that the chosen block doesn't join.

### Selection and keys

A click on a chart node whose block is a statement block (Shapes) selects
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

Clicking a loop's check or take selects the loop block, whose editor
holds its values. The slots drawn on the check are the loop's slots, so
clicking `range(1, n + 1)` on `next in range(1, n + 1)` opens the loop's
editor on its values (`editor.md`, Block editor). The slots are the
loop's, because then one rule, that clicking a slot opens the editor on
it, leads from the check to the values, where beginners most often go
wrong.

### Dragging

The learner may drag a block onto a `+` connector, within or across
regions, as one edit. A touch drag on a chart node starts after a long
press (`pages.md`, Touch), and any other touch drag on the canvas
scrolls it. Starting a touch drag at the first move, as a mouse drag
starts, was rejected, because a chart full of chart nodes would then
leave a finger little room to scroll. The chart refuses a drop that
produces `E_BREAK_OUTSIDE` or `E_RETURN_OUTSIDE`, with a tooltip that
holds that message (`pages.md`, Messages). The connectors inside the
dragged block accept no drop and show no message, because nothing a
learner could change makes that drop valid.

The nearest connector within 28 px of the pointer that accepts the drop
takes it and shows a ring, because a learner aims near a connector
rather than inside its circle. A reach of 22 px, half the width that
takes a tap at 100 %, was rejected. The finger or the ghost hides the
connector during a drag.

A connector that would refuse the drop is never a target and shows no
ring, because a ring promises a drop. A release within 28 px of such a
connector, with no connector that accepts the drop within that reach,
still shows the reason.

A placeholder drawn where the block would go was rejected, because in a
flowchart it moves every chart node below the target, the connectors
that the learner aims at included.

### Diagnostics

A chart node with a diagnostic shows a red dot. Hovering the chart node
with a mouse shows the message and, when `fix` is set, a button that
applies the fix. Its block's editor shows the same message and button at
its top, so a tap, which selects the block and opens its editor, shows
them by touch.

Zoom and highlight states the scale at which the canvas draws the
message.

The message appears in the first of these places with room for it:

- on the chart node's right
- on the chart node's left
- below the chart node
- above the chart node

Three alternatives were rejected:

- the chart node's right whatever the room, because the canvas's edge
  would then cut off the message and its button
- a scroll that makes room on the right, as for the block editor
  (`editor.md`, Block editor). The message opens whenever the pointer
  passes over the chart node, so the chart would scroll under a pointer
  on its way elsewhere.
- the message over the chart node, as the block editor covers it where
  the canvas lacks room for both (`editor.md`, Block editor). The
  message would then hide the chart node that it explains.

Once in its place, the message moves only as far as it must to stay
within the canvas. Beside the chart node, it moves up or down. Below or
above the chart node, it moves left or right. In a canvas lower than the
message, the message scrolls within the canvas's height.

The message stays below the run bar (`run.md`, Run bar), because the run
bar would otherwise cover the message and its button.

A chart node shows no dot, and its block's editor no message at its top,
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

This section states the chart's scale, how the learner zooms and scrolls
the chart, and which chart node the chart highlights.

The chart opens at 100 %, and a chart wider than the canvas scrolls
sideways. Fitting the width on open was rejected, because the scale then
changes with the chart and with the panel's width, and no control
returns to it after a zoom.

A drag that starts on the canvas outside every chart node, connector,
and control scrolls the canvas with the pointer. A drag there that
selects the blocks it encloses was rejected, because the selection holds
one statement block (Editing on the chart, Selection and keys).

The zoom's controls, at the right of the bar below the chart, apart
from the run bar that takes the chart's top right (`run.md`, Run bar):

- `−` and `+` zoom the chart by a factor of 1.25 per click, between
  25 % and 200 %
- `100%` shows the current scale, and clicking it resets the scale to
  100 %

`−`, `+`, and `100%` zoom the chart about the center of the canvas.
Keeping the scroll offsets was rejected, because the learner keeps
looking at the part of the chart they zoomed, and the offsets would move
it out of view.

Ctrl with the wheel over the chart zooms the chart about the pointer,
within 25 % and 200 %, and doesn't zoom the page. A pinch over the chart
zooms it about the pinch's center in the same way.

The pointer's point, or the canvas's center, keeps its place only along
an axis that scrolls at the new scale. A chart narrower than the canvas
stays centered, and a chart shorter than the canvas keeps the room above
it for the run bar, because the canvas can't scroll along that axis.

The canvas draws the block editor (`editor.md`, Block editor) and a
diagnostic's message (Editing on the chart, Diagnostics) at 100 %
whatever the chart's zoom. Zooming them with the chart was rejected,
because a zoom out that fits more of the chart would then shrink the
text the learner reads.

The chart highlights the chart node of the current step (`interpreter.md`,
Steps and batches; `run.md`, Path and marks). On an error, the chart
highlights the chart node of the failing step (`run.md`, Errors).

The canvas scrolls into sight:

- in build mode (`pages.md`, Modes), the selected block's chart node
  each time a block is selected, even the block already selected
- when build mode follows solution mode, the selected block's chart
  node, because the canvas then draws the learner's chart anew from its
  top
- in run mode, the current chart node at every step, even a step that
  stays on the same chart node

The canvas scrolls up or down by the least distance that shows the chart
node with room above and below it. Room ends where the chart ends. In a
canvas too low for that room, the room above equals the room below.
Scrolling only until the chart node touches the canvas's edge was
rejected. The edges that enter and leave the chart node would then be
out of sight. A learner reads from those edges where a run goes next.

Sideways, the canvas scrolls by the least distance that shows the chart
node, with the open editor on its right (`editor.md`, Block editor).

A chart node is in sight only below the run bar (`run.md`, Run bar),
because a scroll carries the chart under the run bar.

## Verification

A test lays out every challenge solution and checks that no two chart
nodes overlap and that the solution's loops and branches take the shapes
that Shapes states. In every branch of a challenge solution, both
regions start on one row, and no condition overlaps a chart node.
