# Run

A run plays the program on the chart, and a submission judges the
program against every test of its challenge. This file states the run
bar, the path and marks on the chart, the narration, runtime errors, the
call stack, and the submission.

## Run bar

The run bar has the controls of the run. It floats over the chart's top
right, beside the chart that the controls drive. These were rejected:

- A band above the chart for the controls. It takes height from the chart
  and moves the chart when a run starts.
- A bar at the foot of the canvas, because the controls overflowed it when
  the learner widened the panel. Its narration was also apart from the
  values that it names (Narration).

The chart starts low enough that the run bar covers none of it on open,
even with the second row of run mode. The chart therefore stays in place
when a run starts. Room only where the run bar would cover a chart node
was rejected, because charts would then start at different heights.

A scroll moves the chart under the run bar.

### Starting a run

When the program has a diagnostic, neither `Run` nor `Submit` starts.
Instead, each:

- shows the chart of the first node with a diagnostic
- selects that node's statement and opens its editor, or, for a function's
  diagnostic, clears the selection and opens the function's editor
- shows its message in that editor (`editor.md`, Block editor,
  Diagnostics)

What the learner hasn't finished (`editor.md`, Block editor, Diagnostics)
is reported only this way.

`Run` is never disabled for a diagnostic, because a disabled button gives
no reason.

When the program has no diagnostic, `Run` pre-runs it with the Input chart
nodes' values (`interpreter.md`, Steps and batches), and puts the page in
run mode.

`Run` opens the panel when it is collapsed, and selects the `Result` tab
(`pages.md`, Panel, Tabs), because the narration and the values of the run
are there.

Run mode disables editing, even while the run is paused. In an edited
program, the same step would be another point of the run. Finding the old
point by node id would fail at the edited block.

A run starts playing at the remembered speed. The speed is `Normal` at
first and persists under `algoflow:layout`. A run started by
`Watch this case` starts paused instead (Submission, Watching a case).

When the pre-run ends in `E_EVENT_LIMIT`, the run bar shows a notice under
the position bar. The notice shows from step 0 and stays for the whole run
mode. A notice only at the run's last step was rejected, because the
learner would first watch a run that can't reach its end.

The notice is the error's message alone (`pages.md`, Messages). A sentence
of its own before the message was rejected, because the message already
says that the run was stopped. The notice would then describe the limit in
other words than the narration and a failed case's rows.

The message of `E_EVENT_LIMIT` says that the application stopped the run.
It names both causes: a loop that may never end, and a program that may do
too much work. These were rejected:

- A message that blames a loop alone. After a run that is only long, such
  as a recursion with many calls, the learner would look for a loop that
  doesn't exist.
- A message that tells the two causes apart, because no rule says whether
  a loop would ever end. A recursion also reaches the limit without a
  loop.
- A number in the message, because the position bar counts steps, not
  events.

### Controls

The run bar's first row has these controls, from its left:

- the play button (below)
- `Back`, `Step`, `Step over`, and `Skip` (`interpreter.md`, Controls)
- `Stop`, which returns to build mode
- the speed

The play button has one of these labels:

- `Run`: in build mode
- `Pause`: while the run is playing
- `Play`: while the run is paused
- `Replay`: at the run's last step. It seeks to step 0 and plays.

`Run` and `Play` are one button, because both start playback. The learner
then pauses with the button that started it.

`Stop` comes right after `Skip`. The step buttons are then between `Stop`
and the play button, so a press meant for `Pause` doesn't end the run.

`Back`, `Step`, `Step over`, `Skip`, and `Stop` are icons, and their
tooltips give their names and keys (`pages.md`, Keyboard). A long press
shows the same tooltip (`pages.md`, Touch). A `Stop` that shows its word
was rejected, because the square is the stop symbol of media players. The
word also set `Stop` apart from the other controls of the run.

The `run.*` labels have no symbol, because the run bar draws each
control's symbol as an icon.

In build mode, the run bar shows the same buttons and disables `Back`,
`Step`, `Step over`, `Skip`, and `Stop`. No button therefore moves when a
run starts. A smaller run bar in build mode, with `Run` and the speed
alone, was rejected. The play button would then be away from the chart's
right edge, or would move when a run starts.

A disabled button gives no reason by itself, so its tooltip says why it
can't act. The tooltip shows on hover only. Showing it on a tap or a long
press was rejected, because nothing on a disabled button tells a learner
that it answers a touch.

In run mode, a second row has the position bar and `step k of N`. The
learner can drag the position bar to any step. The first row stays in
place when the second row appears.

The speed is one button that shows the current speed. It opens a menu of
`Slow`, `Normal`, and `Fast`, in build mode too.

In a canvas narrower than 800 px, the speed shows its icon without its
word, so the run bar covers less of the chart.

Once the run has ended, in `done` or `error`, clicking a chart node also
returns to build mode and opens its block's editor. A finished run has no
position to keep, and one click then leads from an error to its block.

### Breakpoint

Before the run has ended, clicking a chart node sets the breakpoint on it
(`interpreter.md`, Controls). A `Run to this block` action was rejected.
It would need a context menu, which nothing else on the chart has, or a
modifier on the click, which a touch can't give.

When the run is playing, a click on a chart node pauses the run first.

Before the run has ended, a click on the breakpoint's chart node, or a
press of Esc, clears the breakpoint.

The breakpoint's chart node shows it (`chart.breakpoint`).

In build mode, a click edits and sets no breakpoint.

## Path and marks

In run mode, the chart shows the path and the marks of the shown
frame's current pass.

`toPath()` gives the path, the marks, the current chart node, and the
breakpoint from the published state (`interpreter.md`, Published state).
Each is keyed on a chart node, so nothing maps an event back to a chart
node.

A diamond's mark is the `✓` or `✗` that it shows after its check. The mark
is inside the diamond, where the decision is. A diamond without a mark is
empty. The diamond's mark in the marks' column right of the condition was
rejected. It was beside the condition's last comparison there, and read as
that comparison's mark (A comparison's mark).

### The path

The path is the chart nodes that the running frame visited in its
current pass, and the edges that the run followed between them. It
includes the junctions on the way (`language.md`, Flow graph, Edges).

An edge out of a diamond or a check is on the path exactly while its label
is the answer of the chart node's mark. The check that ends a loop
therefore shows its `No` edge, not the `Yes` edge of an earlier visit in
the same pass.

A pass of a loop starts when its diamond or check answers `Yes`. The new
pass takes every chart node of the loop's body off the path, the take
included, and the edges between them. The path then shows the current pass
only.

A `call` starts the called chart with no path and no marks. A `return`
restores the caller's path and marks.

A frame shown by a click on its segment (Call stack) shows its own path
and marks.

`chart.md`, Zoom and highlight, states how the chart shows the current
chart node.

### What a mark shows

A diamond's mark is the answer of its last visit:

- for a diamond of a branch or a `while`: the `compare` of its whole
  condition (`interpreter.md`, Events)
- for a loop's check: its `next`, `✓` when it takes a value and `✗` when
  none is left

A diamond's mark is never the result of a comparison inside the
condition. The last comparison inside `not (a < b)` or `a < b and found`
isn't the answer, and `found` alone has no comparison at all.

### A comparison's mark

`and` and `or` split a condition into lines (`chart.md`, Shapes,
Diamonds). On such a condition, each operand that is a comparison gets the
mark of its own `compare` event (`interpreter.md`, Events). The mark is a
circled `✓` or `✗` on the operand's line, in the marks' column right of
the condition. The chart then shows which comparison decided the answer.
For example: with `year` 1900,
`year % 4 == 0 and year % 100 != 0 or year % 400 == 0` shows `✓`, `✗`, and
`✗`.

Any other operand gets no mark. No event reports the value of an operand
such as `found`. The `compare` inside an operand such as `not (a < b)`
reports a value that isn't the operand's.

Once the diamond has its mark, the chart dims each operand that is a
comparison and has no mark. It also dims the operator that starts the
operand's line. The run never checked that operand. For example: with
`year` 2024, the chart dims `or year % 400 == 0`.

A comparison's mark is cleared with its diamond's mark (Clearing a
mark).

### Clearing a mark

The driver clears a diamond's mark:

- when the diamond is visited again, before the visit's events
- when a loop around it starts a new pass

Without the second rule, a diamond that the current pass skipped would
still show the `✗` of the previous pass. The learner would read it as the
answer of a condition that this pass never evaluated.

A loop's check keeps its `✗` after the loop has ended, because the visit
that ends the loop is a step of its own (`interpreter.md`, Steps and
batches). The check's `No` edge therefore stays on the path. The learner
then sees why the loop ended, and why a loop ended is what a beginner most
often gets wrong about it.

### No values on the chart

The chart draws no variable's value. The learner finds the values in these
places:

- the current step's values: the narration (Narration)
- every variable: the `Result` tab (`pages.md`, Result tab)
- the calls under way: the path bar (Call stack)

Tabs of data, trace, and output under the program were rejected, because
they draw attention away from it.

## Narration

In run mode, the narration describes the current step in one sentence
(`run.narrate.*`). The sentence describes the step's last event other than
a `visit` or a `read`. A step without such an event is narrated as
`Running` and the notation of its chart node, such as `Running break`.

| Event | Sentence |
| --- | --- |
| `compare` | the comparison with its values, then `is` and its result: `3 < 10 is True`; for a diamond's whole condition, its question and answer (Conditions) |
| `next` | the check's question and answer (Conditions) |
| `write` | `i is now 3`; for a loop's take, `Pass 3: i is 3`, with the number of the loop's passes since it was entered (`interpreter.md`, Published state, `pass`) |
| the last two events, when they are two `write` events, each with the other's place in `from` | `Swapped nums[1] and nums[2]` |
| the last two events, when they are a `remove` and then a `write` of the value that it removed | `last is now 2, taken from nums[1]` |
| `insert` | `Added 5 at nums[3]` |
| `remove` | `Removed 7 from nums[2]` |
| `sort` | `Sorted nums` |
| `print` | `Printed Fizz` |
| `call` | `Calling f(2)` |
| `return` | `f returned 4` |
| the end of the run | `Finished in 124 steps`, the count of visible steps that the position bar shows |
| an error | the message (`pages.md`, Messages) |

The narration describes what the chart node did, and the `Result` tab
highlights every place that the step read or wrote (`views.md`,
Highlight). A sentence for each event of the step was rejected, because
the reads would then outnumber the sentence that says what the chart node
did.

A comparison is written as the chart writes it (`blocks.md`, Notation),
except that these are written as their values:

- each variable whose value in the event's frame is a number, a text, a
  true/false value, or none
- each target that a `read` names (`interpreter.md`, Events, `read`)

For example: a comparison of a sort reads `3 > 1`, not
`nums[0] > nums[0 + 1]`. `x in nums` keeps `nums`, because the `read` of
an `in` names the `in` itself.

The narration takes these reads from the whole visit of the chart node,
including the steps before a call that splits it (`interpreter.md`, Steps
and batches). The sentence then shows the values of both operands at the
moment the program decides. For example: `nums[0] > f(1)` reads `3 > 4`.

The row `sort` narrates a sort as the step that the learner chose.
Narrating it by its writes was rejected. Two writes then read as a swap
that the learner never wrote. A list already in order wrote nothing, so
its step read as `Running nums.sort()`.

The sentence of a `print` writes the printed text as `Output` shows it
(`pages.md`, Values on one line), without quotes. These were rejected:

- Quotes around the text's code, because the code already marks where the
  text begins and ends (`pages.md`, Typefaces).
- Quotes as part of the code, as in a text's value on one line, because
  they would tell `print(3)` and `print("3")` apart. Both print the same
  line.

The sentence of a value taken with `pop` says where the value came from.
`last is now 2` alone doesn't say that the list lost it.

`pages.md`, Panel, Result tab, says where the narration is. A narration
line under the chart was rejected, because it was apart from the values
that it names.

Values are written as `pages.md`, Values on one line, states.

A block with a caption is narrated by its statement, not its caption.

### Conditions

The narration writes the `compare` of a diamond's whole condition as the
diamond's question and the label of the edge taken. It writes the
condition as it writes a comparison (Narration). For example:
`3 % 15 == 0 ? No`, `3 > 1 ? Yes`. A sentence with the condition's value,
such as `is false, so No`, would repeat what the mark and the edge already
show.

The narration writes a loop's check as its text and the label of the edge
taken. The text is `next in` and the loop's values, written as a
comparison's operands are. For example: `next in range(1, 4) ? Yes`.

A condition that is one variable keeps its name, because the value alone
wouldn't say what the question is. For example: `found ? Yes`, not
`True ? Yes`.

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

- highlights the chart node of the failing step as an error
- shows the message (`pages.md`, Messages) as the narration
- stops playback
- leaves the path bar on the failing frame's stack

The chart shows an error inside a module function on the chart node of
the statement that called it. That chart node's `Open <name>` carries that
call's arguments (`modules.md`, Operations).

## Call stack

In run mode, the path bar is the call stack: one segment per frame,
with `main` first and the running frame last.

The chart shows the running frame and follows it on every `call` and
`return`. Back and Seek show the frame of the step they reach.

A module function's frame is never a segment, because its call is part of
one step (`interpreter.md`, Steps and batches).

A segment reads `name(args)`. It shows numbers, texts, and true/false
values, and writes any other argument as `…`. It merges adjacent `…` into
one. For example: `hanoi(4, …)`. Writing the word of such an argument's
kind was rejected, because a click on the segment shows the frame's
variables in `Result`. The segment keeps only what a learner reads at a
glance.

The middle segments fold only when the segments don't fit the path bar.
`main` and as many of the newest segments as fit stay. The others fold
into one segment that gives their count, such as `3 more`. Always folding
all but `main` and the last three segments was rejected, because it hides
segments that fit. The learner reads the chain of a recursion's calls in
the call stack.

A click on the folded segment lists the segments in it.

While paused, clicking a segment shows that frame:

- its chart, with the call that it waits for highlighted
- its variables in `Result` (`pages.md`, Result tab)

The next step returns to the running frame.

While playing, a click on a segment pauses first.

## Submission

`Submit` is beside the case selector of the `Result` tab (`pages.md`,
Result tab). It judges the program on every test (`challenges.md`,
Judging), records the attempt (`challenges.md`, Progress), and selects the
`Result` tab.

`Submit` shows its name alone. A `✓` on it was rejected, because `✓` marks
what is solved, passed, or true, and `Submit` has judged nothing yet.

In run mode, `Submit` is disabled, because a verdict during playback would
replace the rows that the learner watches.

A change of the program while `Submit` is judging abandons the
submission. The tab shows no verdict, and no attempt is recorded.

A submission in which a name listed in `defines` (`challenges.md`,
Modules and definitions) resolves to a built-in module records nothing.
In place of a verdict, it shows `{name} comes from the built-in module
{module}. Build it in this program, or Clone the module and build it
there.` (`result.builtin`).

### The submission in the `Result` tab

After `Submit`, the `Result` tab shows the submission in place of the
run's rows, because the panel is too narrow for both.

The tab shows the submission until one of these:

- the next `Run`
- the next `Watch this case`
- a change of the program, because the changed program is no longer the
  one judged

### Wrong Answer

A failed submission shows:

- `Wrong Answer`
- `k of n cases passed`
- one chip per case, `✓` or `✗`, with the first failing one selected
- for the selected case, the rows of the `Result` tab, with the first
  differing one highlighted
- `Watch this case`, with a play icon

A chip of a wrong answer selects the test whose rows are shown. It changes
neither the Input chart nodes nor the run, so the case under the chart
stays the same. `Watch this case` sets the Input chart nodes instead.

A test that ends in a runtime error shows its message (`pages.md`,
Messages) in place of `Output`.

A wrong answer is shown as its rows and nothing else.

The chart node that printed a differing line is rarely the cause. For
example: a loop started at 0 prints `FizzBuzz` from a correct block.

So the application points to no chart node, because pointing to that
chart node would assert what the application doesn't know.

`Watch this case` and Back lead to the cause instead. Only a runtime
error points to a chart node (Errors).

The application writes no sentence about the difference, because no rule
tells a missing line, an extra line, and a different value apart. For
example: `1, 2, 3` against `2, 4, 6` reads as an extra `1`.

`Hints` shows only the challenge's authored hints (`challenges.md`,
Hints). The application generates none.

### Watching a case

`Watch this case` sets the Input chart nodes to the selected case and
starts a run paused at the first difference (`interpreter.md`, Controls).

The first difference is one of these steps, and the narration there says
which (`run.narrate.difference`):

- the step of the `print` that produced the first differing line. The
  narration says `This printed line 1` in place of the event's sentence.
- the last step of the run, when no `print` produced the line or a
  variable differs. The narration says `The run ended here`, or the
  message of the error that ended the run.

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

The count of steps is the number of chart node visits (`Done`), a
module's included. It counts the work done, not the visible steps of the
position bar (`interpreter.md`, Steps and batches). For example:
`dijkstra-heap` shows fewer steps than `dijkstra-grid`, although each heap
call is part of one visible step.

The count is named `Steps`, because each visit of a chart node is a step,
and the position bar only joins a module's into one. A count of events was
rejected, because the learner sees no event on the screen. The number of
events also changes with the events that a block emits.

`Next problem` leads to the first unsolved problem of the current plan
after this one. At the plan's end, it goes on from the plan's start,
because the plan still asks for a problem that the learner skipped.

Once every problem of the plan is solved, `Next problem` leads to the
next row of its section.

After the last problem of a plan with every problem solved,
`Plan complete` with `Back to Problems` takes the place of
`Next problem`. It doesn't open the next plan's first problem, because the
learner chooses what to do next. The Problems page shows the plan as
solved, and what the next plan practices (`pages.md`, Problems page).
