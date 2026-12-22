# Chart

A chart is the flowchart of one routine. The application lays it out from
the routine's flow graph (`language.md`, Flow graph), and the learner
builds the program on it. This file states:

- which chart the canvas shows, and how the path bar names it
- the Input chart nodes
- the shape of every chart node
- how the learner edits on the chart
- the zoom, the scrolling, and the highlight of a run

## Charts and the path bar

The canvas shows a chart or an attribute table. The path bar below it
lists all of them, and shows the path to the one shown.

The application lays each chart out from top to bottom, region by region
of the routine's flow graph. It places every chart node and routes every
edge, so the learner places nothing by hand. These were rejected:

- Sentence blocks, because they write branches as indented text and never
  show two paths.
- A free graph of chart nodes, because the learner would draw edges and
  loops by hand. It also doesn't fit a structured `Program`.

### One chart at a time

The canvas shows one chart or attribute table at a time (`blocks.md`,
Classes). A chart is that of `main` or of one function. The canvas is too
narrow to show several charts side by side at a legible size.

The main chart shows, in order:

- the `Start` terminal
- one Input chart node per input, on a Problem page only (Input chart
  nodes)
- the statements of `main`
- the `End` terminal

A function chart shows `Start name(params)`, its body, and `End`.

### Functions and classes

Clicking `Start name(params)` opens the function's editor. The editor has:

- the name
- the ordered parameters, with controls that add and remove one
- `Delete function`
- `Move to module…` (`modules.md`, Operations)
- the message of each of the function's diagnostics, right below the
  field of the name that it refuses (Editing on the chart, Diagnostics)

The operations on a function are in this editor, because the `Start`
terminal is the function's signature. The path bar only navigates.

The header of a class's attribute table has:

- the same name field
- `Delete class`
- `Move to module…`

### The path bar

The path bar is always present. Hiding it while `main` is the only chart
was rejected, because the `▾` list, with `Add function`, would then be
missing from the page.

The path bar has two parts:

- a `▾` button, which lists `main`, every function, and every class of the
  program, then `Add function` and `Add class`
- the path, with one segment per chart or attribute table. A segment reads
  `main`, `name(params)` for a function, or the class name.

A listed chart or attribute table that isn't the one shown has the mark of
a diagnostic (Editing on the chart, Diagnostics) when it has a diagnostic.
A diagnostic of what the learner hasn't finished doesn't count
(`editor.md`, Block editor, Diagnostics). The button has the mark while
any entry of its list has it.

In build mode, the path is the trail of `Open <name>` (`editor.md`, Block
editor):

- `Open <name>` appends a segment.
- Clicking an earlier segment returns to that chart or attribute table,
  and selects the call block whose `Open <name>` the learner clicked
  there.
- Choosing from `▾` resets the path to that one chart or attribute table.

`run.md`, Call stack, states the path in run mode.

Tabs for `main`, functions, and classes were rejected, because a flat list
shows no calls. Run mode would need a call stack beside the tabs, and one
path states the position in both modes.

## Input chart nodes

An Input chart node shows one input with its value. For example:
`Input n ← 15`. The Input chart nodes are where the learner chooses the
case. Clicking an Input chart node opens a menu of the problem's cases, in
build mode only. For example: `n ← 15`, `n ← 1`.

Choosing a case from the menu sets every Input chart node to that case's
values. It also sets the case selector (`pages.md`, Panel, Result tab) to
that case. The next run uses those values.

## Shapes

A chart node is a figure that the chart draws and joins to others with
edges. The chart draws each chart node of the flow graph and each edge
between them (`language.md`, Flow graph).

`layout()` places each chart node as a `PlacedNode`, which has the chart
node, its place, and its text. The placed chart node has a name of its
own, because `ChartNode` names the chart node of the flow graph.

A chart node has one of five shapes:

- `terminal`: `Start` and `End`
- `input`: an Input chart node
- `junction`: a point where edges join
- `box` or `diamond`: a statement block's box or diamond, or a loop's
  take or check

No chart node's text comes from a catalog. `Start`, `End`, and the `Input`
of an Input chart node are the same in every locale, as a notation is. A
caption is the learner's own text (`editor.md`, Captions). Translating
`Start`, `End`, and `Input` was rejected, because a chart node would then
hold the learner's language beside the notation, in two typefaces
(`docs/design/README.md`, Looks, Typefaces).

A statement block's chart nodes take their shapes from its block
definition's `flow` (`blocks.md`, Flow):

| `flow`   | Chart nodes and edges |
| -------- | --------- |
| absent   | a box with the block's notation (`blocks.md`, Notation) |
| `branch` | a diamond, its two regions, and their merge (Shapes, Diamonds; Shapes, Branches); an empty region is a bare edge |
| `loop`   | a diamond, its body, and a back edge from the body's end to the loop's top, a junction above the diamond; `Yes` leads down into the body, and `No` leads on past the loop |
| `each`   | the check, a diamond, and the take, a box below it (Shapes, Loops); `Yes` leads down from the check to the take, and the take leads into the body; the body, the back edge, and `No` are as for `loop` |
| `jump`   | a box with the notation, whose edge leaves by the right (Shapes, Jumps and `Return`); for `exit` and `next` outside every loop, a box as for an absent `flow` |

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
does. The chart draws it as two chart nodes above its body (`blocks.md`,
Flow):

- its check, a diamond that asks whether a value is left
- its take, a box that stores that value in the loop's variable

For example: the check `next in range(1, n + 1)` and the take `i ← next`.
A run visits both at every pass. The visit of the check that ends the loop
answers `No` (`run.md`, Path and marks).

`while` draws the same diamond with its condition, and no take. Every loop
is therefore a diamond, its body, and a back edge to the loop's top. These
were rejected:

- An init, a check, and an update, as for a counting loop. Python's `for`
  takes the next value whatever its body stored. The run would never visit
  the update, or the check that ends the loop.
- One diamond that asks and stores, such as `i in range(1, n + 1)`.
  Everywhere else in the notation, `in` is the membership test. A diamond
  would also change a variable.
- The values alone in the check, such as `range(1, n + 1)`, because the
  diamond would then not say what it asks.
- The loop-limit pair of JIS X 0121 and ISO 5807, the counted loop of
  Japanese textbooks and the FE exam, because it hides the check. A dashed
  container hides the check too.

The check writes the values as Python writes them, such as
`range(1, n + 1)`.

### Jumps and `Return`

The edge of a `jump` leaves its box by the right and leads to where the
run goes next:

- `exit`: down the lane of the loop's `No` edge, to the junction below the
  loop
- `next`: down a lane beside the loop's body, to the start of the loop's
  back edge
- `end`, such as `Return`: along one vertical line on the right, to `End`

The loop is the innermost loop around the jump.

The chart draws this edge and no edge to the next chart node. An edge to
the next chart node would be a path that the run never takes. A box
without an edge wouldn't say where the run goes.

Each block definition declares its jump, because the chart never
branches on a block's type (`blocks.md`, The block definition).

### Diamonds

The text of a diamond is its condition as the chart writes it
(`blocks.md`, Notation), without `?`. The diamond already shows that it
asks a question, and a `?` after the condition reads as part of the code.
For example: `next in range(1, n + 1)`, `i % 15 == 0`. A block with a
caption shows its caption instead (`editor.md`, Captions).

Condition templates, which write a condition in words such as
`is divisible by` or `equals`, were rejected. They cover only the
conditions that they list. Every other chart node uses the notation, which
reads the same in every language.

A diamond's condition is on the diamond's right, above the `No` edge.
Right of the condition is a column for the marks of its comparisons
(`run.md`, Path and marks, A comparison's mark). The chart keeps the
column in build mode too, so nothing moves when a run starts. These were
rejected:

- The condition on the diamond's left. In a chain, each inner check's
  condition would then be between the outer `Yes` region and the inner
  diamond. The chart would be wider by the condition's length at every
  check.
- The condition inside a box with a small diamond beside it, because the
  diamond marks a decision in every flowchart that the learner meets.

The chart writes each operand of the condition's `and` and `or` on its own
line, from left to right. The operator is at the start of its line, and
all lines start at one left edge. An operand that is itself `and` or `or`
is split the same way. An operator inside parentheses or a call doesn't
split the line. A condition without `and` and `or` stays on one line, and
so do a caption and a draft. These were rejected:

- A split at the space that makes the longer line shortest, because it can
  break a comparison in two. For example: `year % 4 == 0 and year % ` and
  `100 != 0 or year % 400 == 0`.
- An indent that shows which operands `and` binds. The `Python` tab writes
  no such indent, and an indent in Python marks a block.

### Branches

Every branch splits at its diamond. `Yes` leads straight down from the
diamond's bottom corner. `No` leaves the right corner, runs right, and
turns down. Both regions start on one row, whatever they contain, and
merge below, because they are alternatives of one decision. These were
rejected:

- A `yes` region to the right of the whole `no` column. It draws the first
  check's result farthest from that check, beside the next one. It also
  widens the chart by one column per check.
- A fork on a bar below the diamond, `Yes` to the left and `No` to the
  right, because the branch then splits below the decision.

The `no` region's chart nodes are centered on the `No` edge. The edge
turns down at the first place that leaves a space between the two regions.
Each region counts as a column as wide as its widest part. The columns
keep that space even where their chart nodes are on different rows.
Measuring only the chart nodes that share a row was rejected, because two
columns of a chain then seem to touch.

A loop's `No` edge turns down at the first place that stays clear of
everything below the diamond's row that it passes. It passes the take and
the body, with their conditions, marks, lanes, and labels. An inner loop's
`No` edge therefore stays clear of the outer loop's.

A diamond's own condition is above its `No` edge, so it doesn't move the
turn. Turning down past the condition and its marks' column was rejected,
because a long condition would then draw a long edge.

A jump that leaves the `yes` region adds a lane between the regions for
its edge. For example: a `Return`, or a `break` of a loop around the
branch.

The regions merge on a junction below the lower region's last chart node.

A chain is a branch whose `no` region has exactly one statement, and that
statement's `flow` is `branch`. Python writes this `else` as `elif`. The
inner branch is at the top of the outer `no` region, as any other
statement would be. The checks therefore step down to the right in the
order in which Python checks them, each with its result right below it.
These were rejected:

- Each check on its own row, with its `yes` region to its right. The
  learner's eye then goes right to the result and back left to the next
  check. A two-way branch also looks different from a chain.
- The checks in one row, joined by `No` edges. Each check's condition is
  then on the `No` edge that comes into its diamond, and reads as that
  edge's label.
- The chain's regions on one shared row below its last check. Each earlier
  result then moves far down from its own check, on a long `Yes` edge.

### Edges

An edge with a connector has room for it (Editing on the chart,
Connectors). An edge has no connector where no statement can go. For
example: from `Start` to the first Input chart node, or from a loop's
check to its take.

The line from the chart node above a loop down to the loop's diamond has
one connector. The loop's top is on that line, below the connector.

When one region of a branch ends higher than the other, the edge from its
last chart node runs on down to the merge's row.

The edge into a diamond grows with each further line of the diamond's
condition, so the first line stays clear of the chart node above. When a
region of a branch starts with such a diamond, both of the branch's edges
grow, so both regions still start on one row.

An edge ends in an arrowhead where it reaches a chart node, and where a
back edge reaches its loop's top. An edge that reaches any other junction
has no arrowhead, because the edge goes on through the junction.

The chart draws a dot on a junction that two or more edges reach. For
example: a merge that both regions reach, or a loop's top that a back edge
reaches. A dot on every
junction was rejected, because a junction that one edge reaches joins
nothing.

`Yes` and `No` are on the right of their edge:

- on an edge with a connector: beside the connector
- on the edge from a check to its take: at the edge's middle
- a loop's `No`: beside the part of its edge that runs down, on the row of
  the loop's `Yes`. The two answers of a diamond then read on one row.

## Editing on the chart

The learner builds the program on the chart. This section states how the
learner inserts a block at a connector, selects a block, drags it, and
sees which blocks have a diagnostic.

### Connectors

A `+` connector is on every edge where a statement can go:

- before the first chart node and after the last chart node of every
  region
- between chart nodes
- on an empty `Yes`, `No`, or body region

A connector is centered on the straight part of its edge, not counting the
arrowhead. When the straight part is longer than on other edges, the
connector stays as near its start as on those edges. A branch's `No`
connector is on the part of the `No` edge that runs down, on the row of
the `Yes` connector.

Clicking a connector opens the block menu (`editor.md`, Block menu) and
inserts the chosen block at that edge. A palette was rejected, because a
beginner would survey a vocabulary before writing. A `+` where the block
goes keeps attention on the chart.

On a touch screen, a connector takes taps 44 px across at 100 %, because
Apple's Human Interface Guidelines ask for touch targets of 44 pt. The
chart draws the connector smaller.

The width that takes taps scales with the chart. At 25 %, a width of 44 px
would cover the next connector, about 22 px away.

While `main` has no statement, its one connector has the label
`Add your first block` beside it.

Nothing flows on after a `Return`, a jump, or a branch whose regions all
end in one. No connector follows them, and no edge follows such a branch.
A connector on a jump's edge was rejected, because the run would never
reach the block that the learner chose there.

### Selection and keys

A click on a chart node whose block is a statement block (Shapes) selects
that block. The click also opens the block's editor (`editor.md`, Block
editor). These keys work on the selection:

- Delete and Backspace remove it while its editor is closed. A compound
  statement goes with its regions (`editor.md`, Block editor).
- Ctrl/Cmd+D duplicates it.
- Esc closes the editor and clears the selection.

Removing a block with Delete but not with Backspace was rejected, because
a Mac laptop has no separate Delete key.

Only a statement block can be selected, never a function. A function is
removed only by `Delete function` in its editor (Charts and the path bar,
Functions and classes). Selecting a function was rejected. Delete and
Backspace would then either do nothing to it, or remove a definition whose
calls stay on other charts.

Clicking a loop's check or take selects the loop block. Its editor has the
loop's values. The slots drawn on the check are the loop's slots, so one
rule applies to them too: clicking a slot opens the editor on it
(`editor.md`, Block editor). For example: clicking `range(1, n + 1)` on
`next in range(1, n + 1)` opens the loop's editor on its values.

### Dragging

The learner may drag a block onto a `+` connector, within or across
regions, as one edit.

A touch drag on a chart node starts after a long press (`pages.md`,
Touch). Any other touch drag on the canvas scrolls it. Starting a touch
drag without a long press, as a mouse drag starts, was rejected. On a
chart full of chart nodes, a finger would then have little room to scroll.

A mouse drag, of a block or of the canvas (Zoom and highlight), starts
once the pointer moves more than 6 px. A press that moves less is a click.
Starting at the first pixel was rejected. A click by an unsteady hand
would then lift a block or scroll the canvas, instead of selecting a block
or closing the editor (`editor.md`, Block editor).

The chart refuses a drop that produces `E_BREAK_OUTSIDE` or
`E_RETURN_OUTSIDE`, and shows the message in a tooltip (`pages.md`,
Messages). The connectors inside the dragged block accept no drop and show
no message, because the learner can't make that drop valid.

During a drag, the nearest connector that accepts the drop shows a ring
when it is within 28 px of the pointer. Releasing the block then moves it
to that connector. A learner aims near a connector, not inside its circle.
A reach of 22 px, half the width that takes a tap at 100 %, was rejected,
because the finger or the ghost hides the connector.

A connector that would refuse the drop never shows a ring, because a ring
promises a drop. A release within 28 px of such a connector shows the
reason, unless a connector in that reach accepts the drop.

A placeholder drawn where the block would go was rejected. In a flowchart,
it moves every chart node below the target, with the connectors that the
learner aims at.

### Diagnostics

A chart node shows a mark when its block's editor is closed and would
show a message (`editor.md`, Block editor, Diagnostics). The mark is a
triangle with an exclamation mark, at the top left of the chart node's
shape. The top right was rejected, because a diamond's condition starts
there, and the mark would read as part of the condition. A loop over
values shows the mark on its check (Shapes, Loops).

A click on the mark is a click on the chart node, so it opens the editor
that shows the message (Selection and keys).

A chart node shows no mark while its block's editor is open. A mark there
was rejected, because the editor already shows the message beside the
chart node.

A message beside the chart node while the mouse is over it was rejected.
The canvas's edge cut the message off, a scroll closed it, and a touch
screen has no hover.

A function's mark is on the function's `Start` chart node. For example:
`E_DUPLICATE_NAME` for two parameters of one name.

## Zoom and highlight

This section states the chart's scale, how the learner zooms and scrolls
the chart, and which chart node the chart highlights.

The chart opens at 100 %, and a chart wider than the canvas scrolls
sideways. Fitting the width on open was rejected. The scale then changes
with the chart and with the panel's width, and no control returns to it
after a zoom.

A drag that starts on the canvas outside every chart node, connector, and
control scrolls the canvas with the pointer. Selecting
the blocks that such a drag encloses was rejected, because the selection
is one statement block (Editing on the chart, Selection and keys).

The zoom has these controls (`pages.md`, Page layout):

- `−` and `+` zoom the chart by a factor of 1.25 per click, between
  25 % and 200 %.
- `100%` shows the current scale. Clicking it resets the scale to 100 %.

`−`, `+`, and `100%` zoom the chart about the center of the canvas.
Keeping the scroll offsets was rejected. The learner keeps looking at the
part of the chart that they zoomed, and the offsets would move it out of
view.

Ctrl with the wheel over the chart zooms the chart about the pointer,
within 25 % and 200 %, and doesn't zoom the page. A pinch over the chart
zooms it about the pinch's center in the same way.

The pointer's point, or the canvas's center, keeps its place only along an
axis that scrolls at the new scale. A chart narrower than the canvas stays
centered. A chart shorter than the canvas keeps the room above it for the
run bar.

The chart highlights the chart node of the current step (`interpreter.md`,
Steps and batches; `run.md`, Path and marks). On an error, the chart
highlights the chart node of the failing step (`run.md`, Errors).

The canvas scrolls into sight:

- in build mode (`pages.md`, Modes), the selected block's chart node, each
  time a block is selected, even the block already selected
- when build mode follows solution mode, the selected block's chart node,
  because the canvas then draws the learner's chart anew from its top
- in run mode, the current chart node at every step, even a step that
  stays on the same chart node

The canvas scrolls up or down by the least distance that shows the chart
node with room above and below it. Room ends where the chart ends. In a
canvas too low for that room, the room above equals the room below.
Scrolling only until the chart node touches the canvas's edge was
rejected, because the edges around the chart node would be out of sight. A
learner reads from those edges where a run goes next.

Sideways, the canvas scrolls by the least distance that shows the chart
node, with the open editor on its right (`editor.md`, Block editor).

A chart node is in sight only below the run bar, because a scroll moves
the chart under the run bar (`run.md`, Run bar).

## Verification

A test lays out every challenge solution and checks that:

- no two chart nodes overlap
- the solution's loops and branches have the shapes that Shapes states
- in every branch, both regions start on one row
- no condition overlaps a chart node
