# Run

A run plays the program on the chart, and a submission judges the
program against every test of its challenge. This file states the run
bar, the path and marks on the chart, the narration, how a runtime error
shows, the call stack, and the submission.

## Run bar

The run bar holds the run's controls. It floats over the chart's top
right, so the controls stand beside the chart they drive. These were
rejected:

- a band above the chart that holds the controls, because it takes
  height from the chart and moves the chart when a run starts
- a bar at the foot of the canvas, because the controls overflow it when
  the learner widens the panel, and the narration it held stood apart
  from the values it names (Narration)

The run bar fits over the chart's corner because `Back`, `Step`,
`Step over`, and `Skip` are icons and the speed is one menu (Controls).

The chart keeps a margin above it at least as high as the run bar in run
mode, so on open the run bar covers no part of the chart, and the chart
stays in place when a run starts. A scroll carries the chart under the
run bar. A margin only where the run bar would cover a chart node was
rejected, so every chart starts at the same height.

### Starting a run

With diagnostics present, neither `Run` nor `Submit` starts. Instead,
each:

- shows the chart of the first node with a diagnostic
- selects that node's statement, or, for a function's diagnostic, clears
  the selection and opens the function's editor
- shows its message (`chart.md`, Editing on the chart)

What the learner hasn't finished (`chart.md`, Editing on the chart,
Diagnostics) is reported only this way.

`Run` is never disabled for a diagnostic, because a disabled button gives
no reason.

When no diagnostic is present, `Run` pre-runs the program
(`interpreter.md`, Steps and batches) with the Input chart nodes' values
and puts the page in run mode.

`Run` selects the `Result` tab, and it opens the panel when the panel is
collapsed (`pages.md`, Panel, Tabs), because the narration and the values
of the run are there.

Run mode disables editing. Editing stays disabled while paused, because
an edited program replayed to the same step arrives somewhere else, and
resynchronizing by node id breaks on the edited block.

Playback starts at the remembered speed. The speed is `Normal` at first
and persists under `algoflow:layout`.

A run starts playing, except that a run started by `Watch this case`
starts paused (Submission, Watching a case).

A run whose pre-run ends in `E_EVENT_LIMIT` shows a notice in the run
bar under the position bar, from step 0 as playback starts, for the
whole run mode. A notice only at the run's last step was rejected,
because the learner would watch a run that can't reach its end before
learning that it can't.

The notice is the error's message alone (`pages.md`, Messages). A
sentence of the notice's own before the message was rejected, because
the message already says that the run was stopped, and the limit would
then read differently in the notice than in the narration and in a
failed case's rows.

The message of `E_EVENT_LIMIT` says that the application stopped the
run, and it names both causes: a loop that may never end, and a program
that may do too much work. These were rejected:

- a message that blames a loop alone, because a run that is only long,
  such as a recursion that makes many calls, would send the learner
  looking for a loop that doesn't exist
- a message that tells the two causes apart, because no rule says when a
  loop keeps passing, and a recursion reaches the limit without a loop
- a number in the message, because the position bar counts steps, not
  events

### Controls

The run bar's first row holds, from its left:

- the play button: `Run` in build mode, and in run mode `Pause` while
  playing, `Play` while paused, and `Replay` at the run's last step,
  which seeks to step 0 and plays
- `Back`, `Step`, `Step over`, and `Skip` (`interpreter.md`, Controls)
- `Stop`
- the speed

`Run` and `Play` are one button because both start playback, so the
button pressed to start is the one that pauses.

`Stop` stands right after `Skip`, so the step buttons stand between it
and the play button, and a press meant for `Pause` doesn't end the run.
A space that set `Stop` apart from the step buttons was rejected,
because `Stop` acts on the run as they do.

`Stop` returns to build mode.

`Back`, `Step`, `Step over`, `Skip`, and `Stop` are icons, and their
tooltips give their names and keys (`pages.md`, Keyboard). A long press
shows the same tooltip (`pages.md`, Touch). A `Stop` that shows its word
was rejected, because the square is the stop symbol of media players,
and a word set `Stop` apart from the other controls of the run.

The `run.*` labels hold no symbol, because the run bar draws each
control's symbol as an icon.

In build mode, the run bar shows the same buttons, and it disables
`Back`, `Step`, `Step over`, `Skip`, and `Stop`, so no button moves when
a run starts. A smaller run bar in build mode, of `Run` and the speed
alone, was rejected, because the play button would then either float
away from the chart's right edge or move when a run starts.

A disabled button's tooltip says why it can't act, because a disabled
button gives no reason. The tooltip shows on hover only. Showing it on a
tap or a long press was rejected, because nothing on a disabled button
tells a learner that it answers a touch.

In run mode, a second row holds the position bar, which the learner can
drag to any step, and `step k of N`. The run bar keeps its top edge, so
the first row stays in place.

The speed is one button that names the current speed and opens a menu
of `Slow`, `Normal`, and `Fast`. It works in build mode too. A button
that moves to the next speed on each press was rejected, because it
doesn't show which speed a press leads to.

In a canvas narrower than 800 px, the speed shows its icon without its
word, so the run bar covers less of the chart.

A `Run` in the taken-path color or the selection color was rejected,
because those colors mark the path (Path and marks) and the current
chart node.

Once the run has ended, in `done` or `error`, clicking a chart node also
returns to build mode and opens its block's editor. A click edits after
the end because a finished run has no position to keep, so the failing
chart node of an error is one click from its correction.

### Breakpoint

Before the run has ended, clicking a chart node sets the breakpoint on it
(`interpreter.md`, Controls). A `Run to this block` action was rejected,
because it would give chart nodes a context menu, which nothing else on
the chart has, and a modifier on the click has no touch equivalent.

When the run is playing, a click on a chart node pauses the run first.

Before the run has ended, clicking the chart node that holds the
breakpoint, or pressing Esc, clears the breakpoint.

The chart node that holds the breakpoint shows it (`chart.breakpoint`).

The run pauses at each visit of the chart node that holds the breakpoint
(`interpreter.md`, Controls).

`Skip` continues to the next arrival without drawing the steps in
between. When no breakpoint is set, `Skip` continues to the end of the
run.

In build mode, a click edits and sets no breakpoint.

## Path and marks

In run mode, the chart shows the path and the marks of the shown
frame's current pass.

`toPath()` gives the path, the marks, the current chart node, and the
breakpoint from the published state (`interpreter.md`, Published
state). Each of them is keyed on a chart node, so nothing maps an event
back to a chart node.

A diamond's mark is the `✓` or `✗` that it shows after its check.

The mark is drawn inside the diamond, without a circle, so the answer
stands where the decision is. A diamond without a mark is empty. A
circled mark in the marks' column right of the condition (`chart.md`,
Shapes, Diamonds) was rejected, because there it stands on the line of
the condition's last comparison and reads as that comparison's mark
(A comparison's mark).

### The path

The path is the chart nodes that the running frame visited in its
current pass, and the edges that the run followed between them, through
the junctions on the way (`language.md`, Flow graph, Edges). The edge
that leaves a diamond or a check is on the path while that chart node's
mark labels it, so the check that ends a loop shows its No edge and not
the Yes edge of an earlier visit in the same pass.

A pass of a loop starts when its diamond or check answers `Yes`. The new
pass takes off the path every chart node of the loop's body, the take
included, and the edges between them, because the path shows the
current pass only.

In run mode, the chart draws the path in the taken-path color.

A `call` starts the called chart with no path and no marks, as a loop's
new pass does (Clearing a mark). A `return` gives back the caller's path
and marks as they were.

A frame shown by a click on its segment (Call stack) shows its own path
and marks.

In run mode, the chart outlines the current chart node in the selection
color.

`chart.md`, Zoom and highlight, states when the canvas scrolls the
current chart node into sight and the room it keeps around it.

### What a mark shows

A diamond's mark is the answer of its last visit:

- for a diamond of a branch or a `while`: the `compare` of its whole
  condition (`interpreter.md`, Events)
- for a loop's check: its `next`, `✓` when it takes a value and `✗` when
  none is left

A diamond's mark is never the result of a comparison inside the
condition, because the last inner compare of `not (a < b)` or
`a < b and c < d` isn't the answer, and `found` holds no comparison at
all.

### A comparison's mark

On a condition that `and` or `or` splits into lines (`chart.md`, Shapes,
Diamonds), each operand that is a comparison gets the mark of its own
`compare` event (`interpreter.md`, Events): a circled `✓` or `✗` on the
operand's line, in the marks' column right of the condition. So the
chart shows which comparison decided the answer. For example: with
`year` 1900, `year % 4 == 0 and year % 100 != 0 or year % 400 == 0`
shows `✓`, `✗`, and `✗`.

Any other operand gets no mark, because no event reports the value of an
operand such as `found`, and the `compare` inside an operand such as
`not (a < b)` reports a value that isn't the operand's.

Once the diamond has its mark, an operand that is a comparison and has
no mark is drawn gray, with the operator that starts its line, because
the run never checked it. For example: with `year` 2024,
`or year % 400 == 0` is gray.

A comparison's mark is cleared with its diamond's mark (Clearing a
mark).

### Clearing a mark

The driver clears a diamond's mark:

- when the diamond is visited again, before the visit's events
- when a loop around it starts a new pass

A new pass clears the mark because clearing a mark only on a new visit
would leave a diamond that the current pass skipped showing the previous
pass's `✗`, which reads as false now for a condition never evaluated.

A loop's check keeps its `✗` once the loop has ended, and its `No` edge
stays on the path, because the visit that ends the loop is a step of its
own (`interpreter.md`, Steps and batches), and why a loop ended is what a
beginner most often gets wrong about it.

### No values on the chart

The chart draws no variable's value, because the current values are in
the narration (Narration), every variable is in the `Result` tab
(`pages.md`, Result tab), and the call stack is the path bar (Call
stack). These alternatives were rejected:

- tabs of data, trace, and output under the program, because they draw
  attention away from it
- a badge with the loop variable beside a loop's check, because it would
  be out of view while a long body runs and, for a `while`, would need a
  guess of what to show
- a card of values at the chart's top right, because it covers `Yes`
  branches. The run bar stands at that corner because its controls fit
  in one or two rows (Run bar), which a card of every variable doesn't.
- an output strip beside `End`, because it is out of view in a long chart
- a trace table, because it serves instructors, not learners

## Narration

In run mode, the narration describes the current step in one sentence
(`run.narrate.*`): the sentence of the step's last event other than a
`visit` or a `read`. A step with no such event is narrated as `Running`
and the notation of its chart node, such as `Running break`.

| Event | Sentence |
| --- | --- |
| `compare` | the comparison as the chart writes it (`blocks.md`, Notation), with every variable that holds a number, a text, a boolean, or none written as its value in the frame the event ran in, and every item, key, or attribute that the step read written as the value read, then `is` and the comparison's value (`3 < 10 is True`); for a diamond's whole condition, its question and answer (Conditions) |
| `next` | the check's question and answer (Conditions) |
| `write` | `i is now 3`; for a loop's take, `Pass 3: i is 3`, with the number of the loop's passes since it was entered (`interpreter.md`, Published state, `pass`) |
| the last two events, when they are two `write` events that exchange their places, each carrying in `from` the place the other writes | `Swapped nums[1] and nums[2]` |
| the last two events, when they are a `remove` and then a `write` of the value that it removed | `last is now 2, taken from nums[1]` |
| `insert` | `Added 5 at nums[3]` |
| `remove` | `Removed 7 from nums[2]` |
| `sort` | `Sorted nums` |
| `print` | `Printed Fizz` |
| `call` | `Calling f(2)` |
| `return` | `f returned 4` |
| the end of the run | `Finished in 124 steps`, the count of visible steps that the position bar shows |
| an error | the message (`pages.md`, Messages) |

The row `sort` narrates a sort by the step that the learner chose.
Narrating it by its writes was rejected, because two writes then read as
a swap that the learner never wrote, and a list already in order wrote
nothing, so its step read as `Running nums.sort()`.

The sentence of a `print` writes the printed text as `Output` shows it
(`pages.md`, Values on one line), without quotes. Two alternatives were
rejected:

- quotes around the text's code. The code already marks where the text
  begins and ends (`pages.md`, Typefaces).
- quotes as part of the code, as in a text's value on one line.
  `print(3)` and `print("3")` print the same line, and the quotes would
  tell them apart.

The sentence of a value taken with `pop` says where the value came from,
because `last is now 2` alone doesn't say that the list lost it.

The narration describes what the chart node did, and the `Result` tab
highlights every place that the step read or wrote (`views.md`,
Highlight). A sentence for each event of the step was rejected, because
the reads would then outnumber the sentence that says what the chart
node did.

A comparison writes each target that a `read` of its step names
(`interpreter.md`, Events, `read`) as its value, as it writes a
variable. For example: a comparison of a sort reads `3 > 1`, not
`nums[0] > nums[0 + 1]`. `x in nums` keeps `nums`, because the `read` of
an `in` names the `in` itself.

The narration takes these reads from the whole visit of the chart node,
the steps before a call that splits it included (`interpreter.md`, Steps
and batches), so `nums[0] > f(1)` reads `3 > 4` and the narration names
the two values at the moment the program decides.

The narration stands in the `Result` tab, above `Variables`
(`pages.md`, Panel, Result tab), because it names the values that
`Variables` shows. These were rejected:

- a narration line under the chart, because it stands apart from those
  values
- a tooltip beside the current chart node, because it would move with
  every step, cover the chart node it describes, and leave the view near
  an edge

Values are written as `pages.md`, Values on one line, states.

A block with a caption is narrated by its statement, not its caption.

### Conditions

The `compare` of a diamond's whole condition is narrated as the diamond's
question and the label of the edge taken, because `is false, so No` would
say a third time what the mark and the edge show, with a word found
nowhere on the chart.

The narration writes the condition as it writes a comparison
(Narration). For example: `3 % 15 == 0 ? No`, `3 > 1 ? Yes`.

A loop's check is narrated as its text, `next in` and its values, with
its values written as a comparison writes its operands, and the label of
the edge taken. For example: `next in range(1, 4) ? Yes`.

A condition that is one variable instead keeps its name, because its
value in its place would drop the question. For example: `found ? Yes`,
not `True ? Yes`.

### Locations

The narration names a location by the variable that holds it in the
frame the event ran in. It writes the location as the chart writes it:

- an item as `nums[2]`
- an attribute as `node.next`
- a dict's key as `counts["a"]`

A list that no variable of that frame references is `a list`
(`run.narrate.ref.*`). Such a dict is `a dict`.

## Errors

A runtime error:

- outlines the chart node of the failing step in the error color
- shows the message (`pages.md`, Messages) in the narration, in the
  error color
- stops playback
- leaves the path bar on the failing frame's stack

The chart shows an error inside a module function on the chart node of
the statement that called it. That chart node's `Open <name>` carries that
call's arguments (`modules.md`, Operations).

## Call stack

In run mode, the path bar is the call stack: one segment per frame,
with `main` first and the running frame last.

The chart shows the running frame and follows it on every `call` and
`return`. Expanding a call inline in the caller's chart was rejected
because the flowchart becomes hard to read one level down, and the
learner would have two places to edit a function.

Back and Seek show the frame of the step they reach.

A module function's frame is never a segment, because its call is one
step (`interpreter.md`, Steps and batches).

A segment reads `name(args)`, with numbers, texts, and booleans shown and
any other argument written as `…`. Adjacent `…` are merged into one. For
example: `hanoi(4, …)`. Writing the word of such an argument's kind was
rejected, because a click on the segment shows the frame's variables in
`Result`, so the segment keeps only what a learner reads in one word.

The middle segments fold only when the segments don't fit the path bar.
`main` and as many of the newest segments as fit stay, and the others fold
into one segment that gives their count, such as `3 more`. Folding beyond
`main` and the last three segments was rejected, because a recursion's
chain of calls is what the learner reads in the call stack, and folding by
count hides segments that fit.

A click on the folded segment lists the segments it holds.

While paused, clicking a segment shows that frame:

- its chart, with the call it awaits highlighted
- its variables in `Result` (`pages.md`, Result tab)

The next step returns to the running frame.

While playing, a click on a segment pauses first.

## Submission

`Submit`, beside the case selector of the `Result` tab (`pages.md`,
Result tab), judges every test on its own runner (`challenges.md`,
Judging). It records the attempt (`challenges.md`, Progress) and selects
the `Result` tab.

`Submit` shows its name alone. A `✓` on it was rejected, because `✓`
marks what is solved, passed, or true, and `Submit` has judged nothing
yet.

In run mode, `Submit` is disabled, because a verdict arriving during
playback would replace the rows being watched.

A change of the program while `Submit` is judging abandons the
submission: no verdict is shown and no attempt is recorded
(`challenges.md`, Progress).

A submission in which a name listed in `defines` (`challenges.md`,
Modules and definitions) resolves to a built-in module records nothing.
In place of a verdict, it shows `{name} comes from the built-in module
{module}. Build it in this program, or Clone the module and build it
there.` (`result.builtin`).

### The submission in the `Result` tab

After `Submit`, the `Result` tab shows the submission instead of the
run's rows, because the tab can't show a run's rows and a submission's in
320 px.

The tab shows the submission until one of these:

- the next `Run`
- the next `Watch this case`
- a change of the program

A change of the program ends the submission's display because a changed
program is no longer the one judged.

### Wrong Answer

A failed submission shows:

- `Wrong Answer`
- `k of n cases passed`
- one chip per case, `✓` or `✗`, with the first failing one selected
- for the selected case, the rows of the `Result` tab, with the first
  differing one highlighted
- `Watch this case`, with a play icon

A chip of a wrong answer selects which test's rows are shown. It changes
neither the Input chart nodes nor the run (`challenges.md`, Judging).
Setting the Input chart nodes is left to `Watch this case`, so a chip
never changes the case under the chart.

A test that ends in a runtime error shows its message (`pages.md`,
Messages) in place of `Output`.

A wrong answer is shown as its rows and nothing else.

The chart node that printed a differing line is rarely the cause. For
example: a loop started at 0 prints `FizzBuzz` from a correct block.

So the application points to no chart node, because pointing to that
chart node would assert what the application doesn't know.

`Watch this case` and Back lead to the cause instead. Only a runtime
error points to a chart node (Errors).

The application generates no sentence about the difference, because a
sentence that classes the difference as a missing line, an extra line, or
a different value has no rule behind it. For example: `1, 2, 3` against
`2, 4, 6` reads as an extra `1`.

`Hint` names the three authored hints of a challenge (`challenges.md`,
Hints) and nothing generated.

### Watching a case

`Watch this case` sets the Input chart nodes to the selected case and
starts a run paused at the first difference (`interpreter.md`, Controls).

The first difference is one of these steps, and the narration there says
which (`run.narrate.difference`):

- the step of the `print` that produced the first differing line, where
  `This printed line 1` takes the place of the event's sentence
- the last step of the run, when no `print` produced it or a variable
  differs, where the narration says `The run ended here`

The position bar returns to step 0.

### Accepted

An accepted submission shows:

- `Accepted`
- one `✓` chip per case
- the steps of the first case
- `What you used`: the challenge's `takeaway` (`challenges.md`, Schema)
- `Move to module <name>`, when the challenge names a module
  (`challenges.md`, Modules and definitions) and the program has a
  function or class (`modules.md`, Operations)
- `See your program as Python`, which selects the `Python` tab
- `Compare with the solution` (`pages.md`, Problem tab)
- `Open in Playground` (`pages.md`, Help and `⋯`)
- either `Next problem →`, or `Plan complete` with `Back to Problems`

The chips of an accepted submission select nothing.

The problem becomes solved (`challenges.md`, Progress).

The count of steps counts every visit of a chart node (`Done`), a
module's included. The count is the work done, not the visible steps of
the position bar (`interpreter.md`, Steps and batches), so `dijkstra-heap` shows fewer steps than
`dijkstra-grid`, although each heap call is one visible step.

The count is named `Steps`, because a step is one visit of a chart node,
and a module's visits are steps that the position bar joins into one
(`interpreter.md`, Steps and batches). A count of events was rejected,
because an event is nothing that the learner sees on the screen, and the
number of events changes with the events a block emits.

`Next problem` leads to the first unsolved problem of the current plan
after this one. It wraps to the plan's start, because a skipped problem
is one the plan still asks for.

Once every problem of the plan is solved, `Next problem` leads to the
next row of its section.

After the last problem of a plan with every problem solved,
`Plan complete` with `Back to Problems` takes the place of
`Next problem`. `Plan complete` returns the choice to the learner rather
than opening the next plan's first problem, because the Problems page
then shows the plan solved and the next plan with its description
(`pages.md`, Problems page), so the learner reads what the next plan
practices before starting it.
