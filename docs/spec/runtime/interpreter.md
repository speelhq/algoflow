# Interpreter

The interpreter runs a program in the browser. Its runner walks the flow
graph of each routine it runs and emits one event for each thing the run
does. Its driver reads those events as the visible steps the screens
show, one visit of a chart node each, answers the controls of the run
bar, and publishes the state the screens draw. This file states the
runner's interface and how it walks the graph, the events, the runtime
errors, what a block definition's `run` receives, how a module function
runs, the driver, and the check that holds the interpreter to CPython.

## Runner

The runner executes one program and gives out its events one call at a
time.

`run(program, inputs: Record<Name, Data>, seed: number, modules: Module[]): Runner`
executes a program that has no diagnostics.

`modules` lists the modules
the program uses (`modules.md`, Resolution). When the program uses none,
`modules` is empty.

```ts
export type Runner = {
  next(): Event | Done;
  state(): State; // call only when paused
  stdout(): string[];
  draws(): number[]; // every random result in order
};
export type Done =
  | { type: "done"; events: number; visits: number }
  | { type: "error"; error: RuntimeError; events: number };
export type State = { frames: Frame[]; heap: Heap };
export type Frame = { routine: Routine; module?: Name; callNodeId?: NodeId; vars: Map<Name, Value> }; // Modules
export type RuntimeError = {
  nodeId: NodeId;
  code: RuntimeCode;
  params: Record<string, string | number>;
};
```

A frame names its routine by its `Routine` (`language.md`, Program), not
by the function's name, because `main` is a valid function name
(`language.md`, Identifiers), and a frame of a function named `main` would
then read as `main`'s.

Each call of `next()` resumes the program's generator once, and each
value the generator yields is one event.

### Walking the flow graph

The runner runs a routine by walking its flow graph (`language.md`, Flow
graph) from `Start` to `End`. At each chart node that isn't a junction, a
terminal, or an Input chart node, it emits `visit` and does what the
chart node's `part` does:

- `stmt`: runs its block definition's `run`, when it declares one
  (`blocks.md`, Flow)
- `cond`: evaluates its block's condition, emits the `compare` of the
  whole condition (Events, `compare`), and answers `Yes` when the
  condition is true (`language.md`, Semantics, Values and the run)
- `check`: at the visit that enters the loop, evaluates its block's
  `values`, with the `iterate` of their block definition when it declares
  one (Block definitions); at every visit, emits `next` and answers `Yes` when a value
  is left (`language.md`, Semantics, Loops)
- `take`: stores the value that its loop's check took at the loop's
  target, with the context's `store` (Block definitions)

The runner then follows the chart node's one edge out, or the edge that
the answer labels, and passes through every junction on the way.

A visit of a check enters its loop when it arrives along the edge into
the loop's top, and continues the loop when it arrives along a back
edge. The runner keeps, for each loop under way in a frame, its values
and how far it has taken them, and starts them anew when the loop is
entered.

When the walk reaches `End`, the routine returns the value that a
`return` gave, or `None`.

The runner walks the graph, rather than each control block running its
own passes, because the chart then draws exactly the chart nodes and
edges that a run can take (`language.md`, Flow graph).

### Calls

The runner owns the stack of frames. For each call, the runner does
these in order:

1. emits `call`
2. pushes a frame
3. walks the called function's graph
4. emits `return`
5. pops the frame

So a step that ends at a `call` holds the caller's frame on top and
shows the caller's chart, with its chart node, and a step that ends at
a `return` holds the called frame on top and shows the called chart
(Steps and batches). Each step then shows the chart that holds its
chart node, and Step over compares the frame counts of steps that
the same chart shows.

### The end of a run

`next()` ends the run with an error at two limits:

- After the 1,000,000th event, `next()` returns `E_EVENT_LIMIT`.
- When a call would make the stack deeper than 200 frames, `next()`
  returns `E_RECURSION`.

Once `next()` has returned a `Done`, every later call returns that same
`Done` and emits no event, after `done` and after an error alike.
Forbidding the later call was rejected because every caller would then
need a guard for the end of a run, and nothing would catch a caller that
forgot it.

Two runs of one program with the same inputs, seed, and modules emit the
same event sequence.

## Events

An event records one thing the run did. The runner emits the events in
the order Python does those things.

```ts
export type Event =
  | { type: "visit"; node: ChartNodeId; nodeId: NodeId } // `nodeId`: the chart node's block
  | { type: "read"; nodeId: NodeId; refs: Ref[] }
  | { type: "write"; nodeId: NodeId; ref: Ref; value: Value; from?: Ref } // `from`: `swap`, `sort`
  | { type: "insert"; nodeId: NodeId; ref: Ref; value: Value } // `ref`: the new item's place
  | { type: "remove"; nodeId: NodeId; ref: Ref; value: Value } // `ref`: the removed item's place, `value`: its value
  | { type: "compare"; nodeId: NodeId; result: boolean }
  | { type: "next"; nodeId: NodeId; value?: Value } // `value`: absent when none is left
  | { type: "call"; nodeId: NodeId; fn: Name; args: Value[] }
  | { type: "return"; nodeId: NodeId; fn: Name; value: Value }
  | { type: "print"; nodeId: NodeId; text: string };
export type Ref =
  | { var: Name }
  | { heap: HeapId; index: number }
  | { heap: HeapId; key: string }
  | { heap: HeapId; attr: Name };
```

A ref is a place in the run's state: a variable, a list item, a dict
entry, or an object's attribute.

`Done` counts the run:

- `events`: every event, whether or not a visible step shows it
- `visits`: the `visit` events, a module's included (`run.md`,
  Submission, Accepted)

### The order of a visit's events

A visit emits its events in this order:

1. its `visit`
2. the events of its expressions: `read`, `compare`, `call` with its
   `return`, and the `remove` of a `pop`
3. the events of its effect: `write`, `insert`, `remove`, `print`, or
   `next`

The events of the expressions come in the order Python evaluates them, so
`print(nums.pop(), nums[0])` emits the `remove` of the `pop` before the
`read` of `nums[0]`, which reads the list without the item.

A `swap` emits the events of its two places in Python's order
(`language.md`, Semantics, Lists):

1. the events of reading `b`
2. the events of reading `a`
3. the events of finding `a` again, then its `write`
4. the events of finding `b` again, then its `write`

### `read`

The runner emits a `read` in two cases:

- The context's `read` (Block definitions) emits one when it reads an
  item, a key, or an attribute, whether the runner evaluates an
  expression or a `swap` reads its places.
- `in` on a list emits one, with one ref for each item the `in`
  compares.

Reading a variable emits no event.

### `write`

These block definitions emit `write`, directly or through the context's
`store`:

- `assign`
- the take of a loop over values
- `swap`
- `sort`, one `write` for each place whose value it changes, in the
  order of the places
- `new`, one `write` for each attribute it sets

The `write` of a `swap` or a `sort` carries in `from` the place where the
value it writes stood before the statement, so the `Result` tab can tell
values that move between places from values that are set (`views.md`,
Highlight). A `sort` takes each `from` from the places it writes, so its
`from` places are the places it writes, as Highlight requires. Of those
places, it takes the ones that held the same value in their order. For
example: `[2, 3, 2, 1, 0]` sorts to `[0, 1, 2, 2, 3]`, so place 2 keeps
its `2` and gets no `write`, and places 0, 1, 3, and 4 get their values
from places 4, 3, 0, and 1. Python's sort moves the `2` of place 0 to
place 2 instead, but the learner can't tell the two orders apart,
because the same value of the same type looks the same in either place.

A `sort` emits no event of its own, because it only moves values between
places that already exist, which a `write` with `from` records as it does
for a `swap`.

### `insert` and `remove`

`append` and `insert` emit an `insert`, whose `ref` is the new item's
place and whose `value` is its value. `pop` and `delete` emit a `remove`,
whose `ref` is the place the item leaves and whose `value` is the item.
In a list, the items after that place move one place on, and no event
records them, because the `insert` or the `remove` already says that
they move.

An insertion and a removal are events of their own, not forms of `write`,
because a reader that checks only `type` would read such a form as
setting an item, while a `switch` over `type` that misses a new event
fails the type check.

### `compare`

Each comparison `binop` emits `compare`, with the comparison's
result. The comparisons are `== != < <= > >=` and `in`.

A `compare` event's operator and operands are those of its block.

The event doesn't carry the operand values, because the values alone
hide where they came from (`run.md`, Narration). For example: the `3`
and `0` of `i % 15 == 0` don't show where the 3 came from.

When a `cond` diamond has evaluated its condition, the runner emits a
`compare` that carries the condition's node id and the condition's truth
value (`language.md`, Semantics, Values and the run). The driver can't
infer the truth value from the chart node the run visits next, because
an empty region's edge leads to the merge, which both edges reach, and a
loop's `No` edge leads to whatever follows the loop.

When the last event of evaluating the condition is already a `compare`
with that node id, the runner emits none. The last event alone
decides, because a call inside the condition can reach the same diamond
in another frame and emit a `compare` with the same node id, and every
call ends in its `return`.

Each check of a diamond ends in one `compare` of its whole condition.

### `next`

A loop's check emits `next` at each visit, after the events of
evaluating `values` at the visit that enters the loop. It carries the
loop's node id, and in `value` the value that the check takes, or no
`value` when none is left.

The take that follows stores that value with the context's `store`, so
the events of finding the target's place come before its `write`, as the
events of a statement's expressions come before its effect.

`next` is an event of its own, not a `compare`, because the check
compares no operands that the program writes (`compare`).

No event marks the start of a pass. A pass starts where a loop's diamond
or check answers `Yes` (`run.md`, Path and marks). A `loop` event at the
start of each pass was rejected, because the step of a `while`'s first
check then differed from the step of every later check.

## Errors

A runtime error ends the run with a code and its params. This table
lists the codes, what raises each, and its params:

| Code           | Raised by              | params                    |
| -------------- | ---------------------- | ------------------------- |
| `E_UNDEFINED`  | reading a variable never assigned (`language.md`, Scope) | `name` |
| `E_INDEX`      | a list index (`language.md`, Semantics, Values and the run) | `index`, `length` |
| `E_KEY`        | a missing dict key (same)                         | `key`                     |
| `E_ATTRIBUTE`  | a missing attribute (`language.md`, Semantics, Objects) | `cls`, `attr`       |
| `E_TYPE`       | `+` mixing `str` and a number, ordering a number with a `str`, a dict key, a `randint` bound, a list index that isn't an `int` or an item of a value that isn't a list, an `insert` position that isn't an `int`, items that a `sort` can't order, a `sum` item that isn't a number (`language.md`, Semantics) | `left`, `right` |
| `E_VALUE`      | `abs`, `int`, `float`, `len`, `sum`, `range`, or unary `-` of a value of a type it doesn't take, a method on a receiver that isn't of its `on` type (`blocks.md`, Methods), and a loop's values that it can't take (`language.md`, Semantics, Loops) | `op`, `type` |
| `E_NUMBER_TEXT`| `int` or `float` of a text that isn't such a number | `op`, `text`     |
| `E_EMPTY_RANGE`| `randint(a, b)` with `a > b`                      | `a`, `b`                  |
| `E_RANGE_STEP` | `range` with a step of 0 (`language.md`, Semantics, Ranges) |               |
| `E_DIV_ZERO`   | division or modulo by zero; zero to a negative power | |
| `E_POP_EMPTY`  | `pop` on an empty list |                           |
| `E_ARITY`      | `new` with more arguments than attributes         | `name`, `expected`, `got` |
| `E_RECURSION`  | a call deeper than 200 frames (Runner)            |                           |
| `E_EVENT_LIMIT`| the 1,000,000th event (Runner) | |
| `E_RANGE_SIZE` | a `range` of more than 1,000,000 values outside a loop's values (`language.md`, Semantics, Ranges) | `count` |

The params hold:

- `left` and `right`, of `E_TYPE`: the type names of the two operands,
  `int`, `float`, `str`, `bool`, `none`, `list`, `dict`, or the class name
- `op`, of `E_VALUE` and `E_NUMBER_TEXT`: the registry key of the failing
  block (`registryKey`)
- `type`, of `E_VALUE`: the type name of the value
- `count`, of `E_RANGE_SIZE`: the number of values that the `range`
  would give

A `bool` isn't a number for arithmetic, ordering, a list index, or `sum`,
because no program of the block language needs Python's reading of
`True` as `1` in those places.

`E_VALUE` is a code of its own, not an `E_TYPE`, because `E_TYPE` names
two operand types, which fits an operator but names neither the
operation nor the fault. For example, for `abs("x")` an `E_TYPE` message
would read `abs and str …`.

A message writes `op` as the block definition's label, so the message
follows the locale, and no block definition spells a message key.


## Block definitions


A block definition implements its behavior as a generator, its `run`
(`blocks.md`, The block definition). These are the types of `run` and of the
context the runner gives it:

```ts
export type StmtRunner = (block: Stmt, ctx: RunContext) => Generator<Event, Value | undefined, void>; // a value: `return`'s, the routine's value
export type ExprRunner = (block: Expr, ctx: RunContext) => Generator<Event, Value, void>;
export type ExprIterator = (block: Expr, ctx: RunContext) => Generator<Event, Iterator<Value>, void>; // evaluates the arguments, then gives the values one at a time
export type RunContext = {
  program: Program;
  heap: Heap;
  eval(expr: Expr): Generator<Event, Value, void>;   // dispatches through the registry
  locate(target: Expr, at: NodeId): Generator<Event, Ref, void>; // the target's block definition's `locate`
  read(target: Expr, at: NodeId): Generator<Event, { ref: Ref; value: Value }, void>;
  save(ref: Ref, value: Value): void;
  store(target: Expr, value: Value, at: NodeId): Generator<Event, void, void>; // locate, save, its `write`
  call(fn: Name, args: Value[], nodeId: NodeId): Generator<Event, Value, void>;
  fail(nodeId: NodeId, code: RuntimeCode, params?: Record<string, string | number>): never;
  valueError(block: Expr, value: Value): never; // E_VALUE (Errors)
  textError(block: Expr, text: string): never;  // E_NUMBER_TEXT (Errors)
  random: { int(a: number, b: number): number };
  print(line: string): void;
};
```

A block definition's `iterate` evaluates its arguments and gives its
values one at a time, so `for i in range(10**9)` with a `break` builds
no list (`language.md`, Semantics, Ranges).

A statement's `run` is its box's effect (`blocks.md`, Flow). It runs no
statement of a region, and it returns no signal for `break`, `continue`,
or `return`, because those are edges of the graph (Walking the flow
graph). Only `return`'s `run` returns a value.

The context finds a target's place with `locate` and uses that place in
`read` and `store`:

- `locate` evaluates the target's expressions as Python does, the
  container first and then its position or key, and gives the target's
  place as a `Ref`. An error that `locate` raises
  has `at` as its `nodeId`.
- `read` locates the target and reads the value at that place. For a
  variable never assigned, it raises `E_UNDEFINED`. For a place that
  isn't a variable, it emits a `read` with the target's node id (Events).
- `store` locates the target after the block has evaluated the value,
  saves the value, and emits its `write`. The `write` carries `at`, the
  statement that makes the write (Events).

`read` reads a place, and `save` writes one, by its `Ref` variant, not
by the block that found it, so a variable, an item, and the places of a
`swap` share one rule for where a value is and when the runner emits its
`read`.

## Modules

This section states how a call into a module runs, and how a run starts
at a module function instead of `main`.

A call that resolves to a module function (`language.md`, Scope) runs as
a call of a program function runs. Its frame has `module` set to the
module's name.

Inside a module frame, a `call` or a `new` resolves within that module
(`modules.md`, Resolution).

`run` accepts an entry `{ fn: Name; args: Data[] }` in place of `main`. With
an entry:

- The named function of the program or of the module is the first frame.
- `done` carries `value: Data`, the function's return value, and
  `args: Data[]`, the arguments as they are after the run (`modules.md`,
  Resolution; Cases).

## Driver

The driver runs a program for the screens. It reads a runner's events as
visible steps, works through them in batches, answers the controls of the
run bar, and publishes the state the screens draw.

### Steps and batches

A visible step is one visit of a chart node, or one part of a visit
that a call splits: its events, from the event that starts it up to the
next event that starts a step. These
events start a step:

- a `visit` while no module frame is on the stack
- the event after the `call` of a program's function
- the event after the `return` of a program's function

So a press of `Step` always moves along the chart's edges to the next
chart node. A visit that calls a function takes one step up to its
`call`, and goes on in a step after the function's `return`, because the
chart that shows changes at both (`run.md`, Call stack). A module
function's events belong to the step of the visit that calls it, so a
module call is part of one visible step. For example: taking the minimum
of a heap.

A step's chart node is its visit's chart node, or, for a step that
starts after a `return`, the chart node of the visit that made the call.
A step that starts after a `call` and holds no visit, because the
function's body is empty, has the called routine's `End` as its chart
node.

When the run fails, the step of the failing visit ends with the error.

These were rejected:

- a step of one event, because a third to a half of the steps would
  show nothing, and a press of `Step` could leave the chart as it was
- joining only the steps that show nothing to the next step, because an
  item's read would stay a step while a variable's read is none, so steps
  would still differ in size
- two sizes of step, one chart node and one event, because a beginner
  would have to choose between them

The run steps into a function the learner is still building, because
the function belongs to the program until the learner moves it with
`Move to module…`.

The screen uses the word `step` for two counts. The position bar and
the narration count visible steps, and an accepted submission counts
visits, a module's included (`run.md`, Submission, Accepted). Visible steps
count one more for each call of a program function, because the call
splits its visit, and leave out a module function's visits.

`createSteps()` reads a runner one visible step at a time. The pre-run,
Step, Seek, and Skip all read through it, so every count of visible
steps agrees.

To find where a step ends, the driver reads the event after it, unless
the step ends at a `call` or a `return`. That event is a `visit` or the
end of the run, and the runner changes no variable and no heap entry
between a visit's last event and the next `visit`, so the driver
publishes the runner's own state.

The driver works through runners in batches of 20,000 events, with
`setTimeout(0)` between batches, because a batch of that size takes
about 13 ms, under one display frame. An event costs one call of
`next()`, and a call costs about 0.65 µs at the heaviest work measured.
A batch counts events, not visible steps, because a step holds as many
events as its visit makes.

A batch bounded by time was rejected because it would never yield under
the tests' fake timers, which stop `performance.now`.

Run first advances a separate runner to its end in batches. This run is
the pre-run. From the pre-run, Run records:

- `total`: the number of visible steps the runner produced, however the
  run ended.
- `outcome`: how the run ended.
- `prints`: the visible step of each `print`.

Run then creates the shown runner at step 0 and discards the separate
runner.

Run finds the end before it plays, because knowing the end does three
things:

- It tells the learner at once that a loop never ends, because playback
  at the fastest speed would show that only after eighteen hours.
- It gives the position bar its length.
- It lets `Watch this case` open the run at the step that printed the
  first differing line.

A run's seed depends on its test (`challenges.md`, Schema):

- A run of a case takes its test's seed, or seed 1 when the test has
  none.
- A run with no test takes seed 1 too. A Playground program's run is a
  run with no test.

At its end, a run is `done` or in `error`:

- A run of no step is `done` at once.
- A finished run is `done` when it reaches step `total`. There the
  driver calls `next()` once more, so that the runner's frames have
  unwound.
- A failed run is in `error` at step `total`.

A failed run's last step is the failing visit's, which ends with the
error, so the position bar's last position shows the error.

### Controls

The driver answers these controls:

- Step: the next visible step.
- Play: one Step every `1000 / speed` ms, where speed is 1, 4, or 15 for
  `Slow`, `Normal`, and `Fast` (`run.md`, Run bar).
- Seek(k): a new runner advanced to visible step `k` in batches. The
  driver rebuilds `state`, `stdout`, `taken`, `marks`, and `comparisons`
  from every event the runner passes. When `k` is at or after the current
  step, Seek continues the shown runner instead of starting a new one,
  because the shown runner reaches the same position as a new one would
  (Runner).
- Back: Seek(`step - 1`). While a Seek to `k` is in progress, Back is
  Seek(`k - 1`).
- Step over: visible steps, in batches, until the frame count of a step's
  state is at most that of the step it started from, or until the run
  ends.
- Skip: visible steps, in batches and without publishing the steps in
  between, until a pause at the breakpoint or the end of the run.
- Stop: discards the runner.

For Play, a slider of 1 to 50 steps a second was rejected because a
beginner has no use for the number:

- At `Slow`, the learner follows each step.
- At `Normal`, the learner watches a loop go round.
- At `Fast`, the learner reaches a later point while the chart still
  moves.
- With Skip and the position bar, the learner jumps further.

While the pre-run, a Seek, or a Skip works through its batches, `busy`
is true.

While `busy` is true, the play button, Step, and Play do nothing, except
that during a Skip the play button reads `Pause` and cancels the
Skip. They do nothing because a control that took over the runner would
restart the pre-run, or leave a Seek at a step the position bar doesn't
show.

`busy` is a field of its own, not a sixth value of `status`, because a
sixth status would make every test of `status` in the screens
three-way.

The driver holds at most one breakpoint, a chart node of a routine,
`{ routine: Routine; node: ChartNodeId }`, from when the learner sets it
until Stop.

Play, Step over, and Skip pause at the step of each visit of the
breakpoint's chart node, after its events, so the learner sees what the
chart node did. At a visit that a call splits, they pause at its first
step.

Step and Seek ignore the breakpoint.

A breakpoint says by its location where the run pauses. `Next pass`, a
run to the next pass of a loop, was rejected because in bubble sort it
stops at every inner pass, not once per outer pass, and it can't say
which loop is meant. For example: a breakpoint on the outer loop's check
pauses once per outer pass, and one on a `print` pauses at the next
output.

### Published state

The driver publishes these fields:

| Field | Description |
| --- | --- |
| `status` | `idle`, `paused`, `playing`, `done`, or `error` |
| `step` | the current visible step (Controls) |
| `total` | the number of visible steps of the run (Steps and batches) |
| `outcome` | how the pre-run ended, or none (Steps and batches) |
| `prints` | the visible step of each `print` (Steps and batches) |
| `stepEvents` | the events of the current visible step, none at step 0 (Steps and batches) |
| `state` | refreshed after each step of Step and Play, at the end of each batch, and on pause, done, and error |
| `frame` | the index of the frame shown (`run.md`, Call stack) |
| `stdout` | the shown runner's output (Runner) |
| `marks` | the last answer of each diamond and check in the shown frame's current pass, by chart node (`run.md`, Path and marks) |
| `comparisons` | for each diamond's chart node, the result of each comparison inside its condition since its mark was last cleared (`run.md`, Path and marks, A comparison's mark) |
| `taken` | the chart nodes visited in the shown frame's current pass (`run.md`, Path and marks) |
| `pass` | for a step of a loop's take, the number of that loop's passes since the visit that entered it (`run.md`, Narration) |
| `activeNode` | the chart node of the current step, or of the failing step (Steps and batches; `chart.md`, Zoom and highlight) |
| `breakpoint` | a chart node of a routine, or none (Controls) |
| `busy` | a boolean (Controls) |
| `caseIndex` | the chosen case (`chart.md`, Input chart nodes) |
| `verdict` | the chosen case's result (`challenges.md`, Judging), only while the run is at step `total` |
| `difference` | `{ step, line? }`, the step at which a run started by `Watch this case` opened (`run.md`, Submission), until Stop |

The driver keeps `taken`, `marks`, and `comparisons` per frame:

- A `call` starts them empty for the called frame.
- A `return` gives back the caller's as they were.

A published `state` is a copy of the frames' variables and of the heap,
so a later step doesn't change it. A shallow copy would share the
runner's maps and change at the next step, so a screen could neither
compare two states nor memoize on one.

A copy one level deep is enough, because values are immutable records.

The driver refreshes `state` while playing because the `Result` tab
follows every step, the fastest speed included.

The driver updates `taken` and `pass` from every visible step it passes,
because neither can be rebuilt from `stepEvents` after a Seek.

`Watch this case` is an option of Run, not a step that the caller passes
to Run, because only the driver's own pre-run knows where the first
differing line was printed.

## CPython check

The check holds the interpreter to CPython on every test of every
challenge. For each test, the check:

1. runs the interpreter on `solution`
2. emits Python and writes a script
3. runs the script with `python3`
4. compares CPython's result with the interpreter's by the judge's
   equality (`challenges.md`, Judging)

The script has three parts, in this order:

1. a shim: `random.randint` returns the runner's `draws()` in order and
   raises when they run out
2. the emitted code with the test's inputs
3. an epilogue that prints one JSON line,
   `{"stdout": [...], "vars": {...}}`, by the `toData` rules

The epilogue writes Python's values as `Data` itself, so the one
equality rule that judges an expectation also compares the two engines.

The check writes each module the solution uses (`emitter.md`, Modules) as
`<name>.py` beside the script.

The check also emits every built-in module (`modules.md`, Built-in
modules) on its own and compiles it with `python3 -m py_compile`.

## Verification

Tests cover:

- the rules of `language.md`, Semantics, Values and the run, in the
  tests of `src/runtime`
- each runtime error code, with the rule or the block definition that
  raises it
- the same event sequence for the same program, inputs, seed, and
  modules (Runner), in the tests of `src/runtime` and `src/store/run.ts`
- every statement of Driver, in the tests of `src/runtime` and
  `src/store/run.ts`
- for every challenge solution and test, that each `visit` of the run is
  of a chart node of the routine's flow graph, reached from the chart
  node before it along the graph's edges (Walking the flow graph)
