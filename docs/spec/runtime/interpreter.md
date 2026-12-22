# Interpreter

The interpreter runs a program in the browser. It has two parts. The
runner walks the flow graph of each routine and emits one event for each
thing that the run does. The driver groups those events into visible
steps, answers the run bar's controls, and publishes the state that the
screens draw. This file states what both parts do, and how a check
compares the interpreter with CPython.

## Runner

The runner executes one program and gives out its events one call at a
time.

`run(program, inputs: Record<Name, Data>, seed: number, modules: Module[]): Runner`
executes a program that has no diagnostics.

`modules` lists the modules that the program uses (`modules.md`,
Resolution). It is empty when the program uses none.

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
(`language.md`, Identifiers). A name alone couldn't tell the frame of such
a function from the frame of `main`.

Each call of `next()` resumes the program's generator once. Each value
that the generator yields is one event.

### Walking the flow graph

The runner runs a routine by walking its flow graph (`language.md`, Flow
graph) from `Start` to `End`. It passes through a junction, a terminal,
and an Input chart node without an event. At any other chart node, it
emits `visit` and does what the chart node's `part` does:

- `stmt`: runs its block definition's `run`, when it declares one
  (`blocks.md`, Flow).
- `cond`: evaluates its block's condition and emits the `compare` of the
  whole condition (Events, `compare`). It answers `Yes` when the condition
  is true (`language.md`, Semantics, Values and the run).
- `check`: emits `next`, and answers `Yes` when a value is left
  (`language.md`, Semantics, Loops). At the visit that enters the loop, it
  first evaluates its block's `values`. It uses the `iterate` of their
  block definition, when that declares one (Block definitions).
- `take`: stores the value from the loop's check in the loop's target,
  with the context's `store` (Block definitions).

The runner then follows the chart node's one edge out, or the edge with
the answer as its label.

A visit of a check enters its loop when it arrives along the edge into
the loop's top. It continues the loop when it arrives along a back edge.
For each loop under way in a frame, the runner keeps the loop's values and
how many it has taken. It starts them anew when it enters the loop again.

When the walk reaches `End`, the routine returns the value that a
`return` gave, or `None`.

The runner walks the graph. No control block runs its own passes, because
the chart then draws exactly the chart nodes and edges that a run can take
(`language.md`, Flow graph).

### Calls

The runner owns the stack of frames. For each call, the runner does
these in order:

1. emits `call`
2. pushes a frame
3. walks the called function's graph
4. emits `return`
5. pops the frame

Each step therefore shows the chart that has its chart node (Steps and
batches):

- A step that ends at a `call` has the caller's frame on top, and shows
  the caller's chart.
- A step that ends at a `return` has the called frame on top, and shows
  the called chart.

### The end of a run

`next()` ends the run with an error at two limits:

- After the 1,000,000th event, `next()` returns `E_EVENT_LIMIT`.
- When a call would make the stack deeper than 200 frames, `next()`
  returns `E_RECURSION`.

Once `next()` has returned a `Done`, every later call returns that same
`Done` and emits no event. This holds after `done` and after an error.
Forbidding the later call was rejected, because every caller would then
need a guard for the end of a run. Nothing would catch a caller without
one.

Two runs of one program with the same inputs, seed, and modules emit the
same event sequence.

## Events

An event records one thing that the run did. The events are in the order
in which Python does those things.

```ts
export type Event =
  | { type: "visit"; node: ChartNodeId; nodeId: NodeId } // `nodeId`: the chart node's block
  | { type: "read"; nodeId: NodeId; refs: Ref[] }
  | { type: "write"; nodeId: NodeId; ref: Ref; value: Value; from?: Ref } // `from`: `swap`, `sort`
  | { type: "insert"; nodeId: NodeId; ref: Ref; value: Value } // `ref`: the new item's place
  | { type: "remove"; nodeId: NodeId; ref: Ref; value: Value } // `ref`: the removed item's place, `value`: its value
  | { type: "sort"; nodeId: NodeId; heap: HeapId } // `heap`: the sorted list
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
2. the events of its expressions: `read`, `compare`, and `call` with its
   `return`
3. the events of its effect: `write`, `insert`, `remove`, `sort`,
   `print`, or `next`

A `swap` emits the events of its two places in Python's order
(`language.md`, Semantics, Lists):

1. the events of reading `b`
2. the events of reading `a`
3. the events of finding `a` again, then its `write`
4. the events of finding `b` again, then its `write`

### `read`

The runner emits a `read` in two cases:

- The context's `read` (Block definitions) emits one when it reads an
  item, a key, or an attribute. It does so for an expression and for the
  places of a `swap`. The `nodeId` of that `read` names the target, such
  as `nums[0]`.
- `in` on a list emits one, with one ref for each item the `in`
  compares. The `nodeId` of that `read` names the `in` expression, not a
  target. On an empty list, `in` emits no `read`, because it compares no
  item.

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

The `write` of a `swap` or a `sort` has a `from`: the place of the written
value before the statement. The `Result` tab can then show which
values moved and which were set (`views.md`, Highlight). A `sort` keeps
equal values in their order, as Python's stable sort does, so each `from`
names one place.

A `sort` emits its `write` events, and then a `sort` with its list. The
narration can then name the step as the learner chose it, however many
values moved (`run.md`, Narration).

### `insert` and `remove`

`append` and `insert` emit an `insert`. Its `ref` is the new item's place,
and its `value` is the item. `pop` emits a `remove`. Its `ref` is the
place that the item leaves, and its `value` is the item.

The items after that place move by one place, and no event records the
move. The `insert` or the `remove` already implies it.

An insertion and a removal are events of their own, not forms of `write`.
Code that checks only `type` would otherwise read them as setting an item.
A `switch` over `type` that misses an event fails the type check.

### `compare`

Each comparison `binop` emits `compare`, with the comparison's
result. The comparisons are `== != < <= > >=` and `in`.

A `compare` event's operator and operands are those of its block. The
event doesn't contain the values of the operands, because they don't show
where they came from (`run.md`, Narration). For example: the `3` and `0`
of `i % 15 == 0` don't show that the 3 came from `i % 15`.

Each check of a `cond` diamond ends in one `compare` of its whole
condition. This `compare` has the condition's node id and its truth value
(`language.md`, Semantics, Values and the run). The driver can't find the
truth value from the next chart node. When both regions
are empty, the `Yes` edge and the `No` edge lead to the same chart node.

When the condition's last event is already a `compare` with that node id,
the runner emits no second one. Only the last event counts. A call inside
the condition can reach the same diamond in another frame, and emit a
`compare` with the same node id. Such a call always ends in its `return`.

### `next`

A loop's check emits `next` at each visit. At the visit that enters the
loop, the events of evaluating `values` come first. `next` has the
loop's node id. Its `value` is the value that the check takes, and is
absent when none is left.

The take that follows stores that value with the context's `store`. The
events of finding the target's place therefore come before the `write`.

`next` is an event of its own, not a `compare`, because the check compares
no operands of the program (`compare`).

No event marks the start of a pass. A pass starts where a loop's diamond
or check answers `Yes` (`run.md`, Path and marks). A `loop` event at the
start of each pass was rejected. The first check of a `while` would then
have different events from every later check.

## Errors

A runtime error ends the run with a code and its params:

| Code           | Raised by              | params                    |
| -------------- | ---------------------- | ------------------------- |
| `E_UNDEFINED`  | reading a variable never assigned (`language.md`, Scope) | `name` |
| `E_INDEX`      | a list index (`language.md`, Semantics, Values and the run) | `index`, `length` |
| `E_KEY`        | a missing dict key (same)                         | `key`                     |
| `E_ATTRIBUTE`  | a missing attribute (`language.md`, Semantics, Objects) | `cls`, `attr`       |
| `E_TYPE`       | `+` mixing `str` and a number, ordering a number with a `str`, a dict key, a `randint` bound, a list index that isn't an `int` or an item of a value that isn't a list, a `sum` item that isn't a number (`language.md`, Semantics) | `left`, `right` |
| `E_OPERAND`    | unary `-` of a value that isn't a number          | `type`                    |
| `E_VALUE`      | `abs`, `int`, `float`, `len`, `sum`, or `range` of a value of a type it doesn't take, or a method on a receiver of a type it doesn't take | `name`, `type` |
| `E_NUMBER_TEXT`| `int` or `float` of a text that isn't such a number | `name`, `text`   |
| `E_LOOP_VALUES`| a loop's values that it can't take (`language.md`, Semantics, Loops) | `type` |
| `E_EMPTY_RANGE`| `randint(a, b)` with `a > b`                      | `a`, `b`                  |
| `E_RANGE_STEP` | `range` with a step of 0 (`language.md`, Semantics, Ranges) |               |
| `E_DIV_ZERO`   | division or modulo by zero; zero to a negative power | |
| `E_POP_EMPTY`  | `pop` on an empty list |                           |
| `E_ARITY`      | `new` with more arguments than attributes         | `name`, `expected`, `got` |
| `E_RECURSION`  | a call deeper than 200 frames (Runner)            |                           |
| `E_EVENT_LIMIT`| the 1,000,000th event (Runner) | |
| `E_RANGE_SIZE` | a `range` of more than 1,000,000 values outside a loop's values (`language.md`, Semantics, Ranges) | `count` |

The params are:

- `left` and `right`, of `E_TYPE`: the type names of the two operands,
  `int`, `float`, `str`, `bool`, `none`, `list`, `dict`, or the class name
- `name`, of `E_VALUE` and `E_NUMBER_TEXT`: the failing call's `callee`
  name, such as `abs` (`blocks.md`, The block definition)
- `type`, of `E_OPERAND`, `E_VALUE`, and `E_LOOP_VALUES`: the type name of
  the value
- `count`, of `E_RANGE_SIZE`: the number of values that the `range`
  would give

Writing the call's label as `name` was rejected. A label is worded for a
row of the value list (`blocks.md`, Value list entries), not as the
subject of a message. For example, a message would read
`As whole number cannot read the text "4.2"`.

A `bool` isn't a number for arithmetic, ordering, a list index, or `sum`.
Python reads `True` as `1` there, and no program of the block language
needs that.

`E_VALUE` is a code of its own, not an `E_TYPE`. The params of `E_TYPE`
are two operand types, and a call can have one argument. For example, the
message for `abs("x")` would read `abs and str …`.

`E_LOOP_VALUES` and `E_OPERAND` are codes of their own, not `E_VALUE`,
because neither a loop nor unary `-` has a `callee` name for the message.

## Block definitions

A block definition implements its behavior as a generator, its `run`
(`blocks.md`, The block definition). These are the types of `run` and of
the context that the runner gives it:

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
  valueError(call: Expr, value: Value): never; // E_VALUE (Errors)
  textError(call: Expr, text: string): never;  // E_NUMBER_TEXT (Errors)
  random: { int(a: number, b: number): number };
  print(line: string): void;
};
```

A block definition's `iterate` evaluates its arguments and gives its
values one at a time. For example, `for i in range(10**9)` with a `break`
builds no list (`language.md`, Semantics, Ranges).

A statement's `run` is its box's effect (`blocks.md`, Flow). It runs no
statement of a region. It returns no signal for `break`, `continue`, or
`return`, because those are edges of the graph (Walking the flow graph).
Only the `run` of `return` returns a value.

The context finds a target's place with `locate` and uses that place in
`read` and `store`:

- `locate` evaluates the target's expressions as Python does, the
  container first and then its position or key. It gives the target's
  place as a `Ref`. An error that `locate` raises has `at` as its
  `nodeId`.
- `read` locates the target and reads the value at that place. For a
  variable never assigned, it raises `E_UNDEFINED`. For a place that
  isn't a variable, it emits a `read` (Events, `read`).
- `store` locates the target after the block has evaluated the value,
  saves the value, and emits its `write`. The `nodeId` of the `write` is
  `at`, the statement that writes (Events).

`read` and `save` act on a place by its `Ref` variant, not by the block
that found it. Variables, items, and the places of a `swap` therefore
share one rule. It says where a value is and when the runner emits its
`read`.

## Modules

A call that resolves to a module function (`language.md`, Scope) runs like
a call of a program's function. Its frame has `module` set to the
module's name.

Inside a module frame, a `call` or a `new` resolves within that module
(`modules.md`, Resolution).

`run` accepts an entry `{ fn: Name; args: Data[] }` in place of `main`. With
an entry:

- The named function of the program or of the module is the first frame.
- `done` carries `value: Data`, the function's return value, and
  `args: Data[]`, the arguments after the run (`modules.md`, Resolution;
  Cases).

## Driver

The driver runs a program for the screens. This section states what a step
is, what each control does, and which state the driver publishes.

### Steps and batches

A visible step is one visit of a chart node, or one part of a visit that a
call splits. A step contains the event that starts it, and every event
before the next event that starts a step. These events start a step:

- a `visit` while no module frame is on the stack
- the event after the `call` of a program's function
- the event after the `return` of a program's function

A press of `Step` therefore moves along the chart's edges to the next
chart node, unless a call splits the visit.

A visit that calls a program's function is split into a step that ends at
the `call` and a step that starts after the `return`. The shown chart
changes at both (`run.md`, Call stack).

A module function's events belong to the step of the visit that calls it,
so a module call is part of one visible step. For example: taking the
minimum of a heap.

A step's chart node is one of these:

- for a step with a visit: the chart node of the visit
- for a step that starts after a `return` and has no visit: the chart
  node of the visit that made the call
- for a step that starts after a `call` and has no visit: the called
  routine's `End`. The function's body is then empty.

When the run fails, the step of the failing visit ends with the error.

These kinds of step were rejected:

- One event, because a third to a half of the steps would show nothing.
  A press of `Step` could then leave the chart as it was.
- One event, with the steps that show nothing joined to the next step.
  An item's read would be a step and a variable's read would be none, so
  steps would still differ in size.
- Two sizes, one chart node and one event, because a beginner would have
  to choose between them.

The run steps into the program's own functions. A function belongs to the
program until the learner moves it with `Move to module…`.

The screen uses the word `step` for two counts:

- The position bar and the narration count visible steps. A step without
  a visit counts too, and a module function's visits don't.
- An accepted submission counts visits, a module's included (`run.md`,
  Submission, Accepted).

`createSteps()` reads a runner one visible step at a time. The pre-run,
Step, Seek, and Skip all read through it, so every count of visible
steps agrees.

A step that ends at a `call` or a `return` ends there. To find the end of
any other step, the driver reads the event after it, which is a `visit` or
the end of the run. Between the step's last event and that event, the
runner changes no variable and no heap entry. The driver can therefore
publish the runner's own state.

The driver works through runners in batches of 20,000 events, with
`setTimeout(0)` between batches. A batch takes about 13 ms, less than one
display frame, because one call of `next()` takes about 0.65 µs at the
heaviest work measured. A batch counts events, not visible steps, because
the number of events in a step varies.

A batch with a time limit was rejected. It would never yield under the
tests' fake timers, because they stop `performance.now`.

Run first advances a separate runner to its end in batches. This run is
the pre-run. From the pre-run, Run records:

- `total`: the number of visible steps, however the run ended
- `outcome`: how the run ended
- `prints`: the visible step of each `print`

Run then creates the shown runner at step 0 and discards the separate
runner.

Run finds the end before it plays, for these uses:

- The learner sees at once that a loop never ends. Playback at the
  fastest speed would show it only after hours.
- The position bar gets its length.
- `Watch this case` can open the run at the step that printed the first
  differing line.

A run's seed depends on its test (`challenges.md`, Schema). A run of a
case has its test's seed, or seed 1 when the test has none. A run with no
test, such as a Playground program's, has seed 1 too.

At its end, a run is `done` or in `error`:

- A run of no step is `done` at once.
- A finished run is `done` when it reaches step `total`. There the
  driver calls `next()` once more, so that the runner's frames have
  unwound.
- A failed run is in `error` at step `total`. Its last step is the failing
  visit's, so the position bar's last position shows the error.

### Controls

The driver answers these controls:

- Step: the next visible step.
- Play: one Step every `1000 / speed` ms, where speed is 1, 4, or 15 for
  `Slow`, `Normal`, and `Fast` (`run.md`, Run bar).
- Seek(k): a new runner advanced to visible step `k` in batches. The
  driver rebuilds `state`, `stdout`, `taken`, `marks`, and `comparisons`
  from every event that the runner passes. When `k` is at or after the
  current step, Seek continues the shown runner. A new runner would reach
  the same position (Runner).
- Back: Seek(`step - 1`). While a Seek to `k` is in progress, Back is
  Seek(`k - 1`).
- Step over: visible steps, in batches, until the run ends or a step's
  state has no more frames than the starting step's.
- Skip: visible steps, in batches and without publishing the steps in
  between, until a pause at the breakpoint or the end of the run.
- Stop: discards the runner.

For Play, a slider of 1 to 50 steps a second was rejected, because a
beginner has no use for the number.

While the pre-run, a Seek, or a Skip works through its batches, `busy`
is true.

While `busy` is true, Step, Play, and the play button do nothing. Only
during a Skip does the play button work: it reads `Pause` and cancels the
Skip. A control that took over the runner would restart the pre-run, or
leave a Seek at a step that the position bar doesn't show.

`busy` is a field of its own, not a sixth value of `status`. A sixth value
would add a case to every test of `status` in the screens.

The driver has at most one breakpoint, from when the learner sets it until
Stop. A breakpoint is a chart node of a routine,
`{ routine: Routine; node: ChartNodeId }`.

Play, Step over, and Skip pause at the step of each visit of the
breakpoint's chart node. They pause after its events, so the learner sees
what the chart node did. At a visit that a call splits, they pause at its
first step.

Step and Seek ignore the breakpoint.

`Next pass`, a control that runs to the next pass of a loop, was rejected.
In bubble sort, it would stop at every inner pass, and it can't say which
loop is meant. A breakpoint's chart node says which loop. For example: a
breakpoint on the outer loop's check pauses once per outer pass.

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
| `loopVarsOutside` | the shown frame's loop variables while the run is outside their loop (`pages.md`, Result tab) |
| `activeNode` | the chart node of the current step, or of the failing step (Steps and batches; `chart.md`, Zoom and highlight) |
| `breakpoint` | a chart node of a routine, or none (Controls) |
| `busy` | a boolean (Controls) |
| `caseIndex` | the chosen case (`chart.md`, Input chart nodes) |
| `verdict` | the chosen case's result (`challenges.md`, Judging), only while the run is at step `total` |
| `difference` | `{ step, line? }`, the step at which a run started by `Watch this case` opened (`run.md`, Submission), until Stop |

The driver keeps `taken`, `marks`, and `comparisons` per frame (`run.md`,
Path and marks).

A published `state` is a copy of the frames' variables and of the heap, so
a later step doesn't change it. The copy includes the maps, because a
shared map would change at the next step. A screen could then neither
compare two states nor memoize on one. The copy doesn't include the
values, because they are immutable records.

The driver refreshes `state` while playing, because the `Result` tab
follows every step, even at the fastest speed.

The driver updates `taken` and `pass` from every visible step that it
passes, because `stepEvents` alone can't rebuild them after a Seek.

`Watch this case` is an option of Run. The caller can't pass a step
instead, because only the driver's own pre-run knows where the first
differing line was printed.

## CPython check

The check compares the interpreter with CPython on every test of every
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

The epilogue writes Python's values as `Data`, so the judge's equality can
compare the two results.

The check writes each module that the solution uses (`emitter.md`,
Modules) as `<name>.py` beside the script.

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
- for every challenge's solution and test, that the routine's flow graph
  leads from the chart node of each `visit` to the next one's (Walking the
  flow graph)
