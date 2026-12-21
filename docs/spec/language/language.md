# Language

This file states the program model: how a program is stored as an AST,
how its values are written in files and held during a run, the flow
graph of each routine, what each statement and expression means, which
names are visible where, which faults validation reports, how a program
is edited, and where it persists.

## Identifiers

Identifiers are the names in a program. A name has one of two forms:

- A variable, function, parameter, or attribute name matches
  `/^[a-z_][a-z0-9_]*$/`.
- A class name matches `/^[A-Z][A-Za-z0-9]*$/`.

No name is in `RESERVED`:

```
False None True and as assert async await break class continue def del elif
else except finally for from global if import in is lambda nonlocal not or
pass raise return try while with yield
list dict set len print range min max sum abs input str int float bool
tuple id type self math random round sorted
```

## Program

A program is one `Program` value:

```ts
export type Program = {
  version: 2;
  title: string;
  challengeId?: string;
  inputs: InputDecl[]; // empty in Playground (`scope.md`, Curriculum)
  classes: ClassDef[];
  functions: FunctionDef[];
  main: Stmt[];
};
export type InputDecl = { name: Name; kind: Kind };
export type ClassDef = { id: NodeId; name: Name; attributes: Attribute[] };
export type Attribute = { name: Name; default: Data }; // Semantics, Objects
export type FunctionDef = { id: NodeId; name: Name; params: Name[]; body: Stmt[] };
export type Routine = "main" | NodeId; // `main`, or a function by its node id
export type NodeId = string; // 12-char nanoid
export type Name = string;
```

A block is a statement or an expression that the learner places, made
from a block definition (`blocks.md`). In the code, a block is a
`Block`: a `Stmt` or an `Expr`. A function is not a block.

A node is a block, a function, or a class. Every node has a node id,
which is a `NodeId`.

Within a program, node ids are unique.

Function names, class names, and input names are unique within a program,
and they don't collide with each other.

A member of a class or of an object is an attribute, as Python calls it
when it reports a missing one with `AttributeError`. Field was rejected
as its name, because a field is the place in the block editor where the
learner types (`editor.md`, Block editor).

A routine is `main` or a function. Each routine has its own statements
and variables.

In the code, a routine is a `Routine`: `"main"`, or the node id of a
function. `"main"` is never a node id, because a node id has 12
characters.

A region is an ordered list of statements: `main`, a function's body, or
the statements of a `body` slot (`blocks.md`, Slots).

An input declares only its name and its kind. Its value comes from the
chosen case (`challenges.md`, Schema), because a value in the program
would be a second copy of one case. The chart and the `Python` tab would
then show that copy while Run used another case.

## Data

`Data` is the JSON form in which program files and challenge files write
a value. A run works on `Value`s instead (Run-time values), and
`toValue()` and `toData()` convert between the two.

```ts
export type Data =
  | number // integer → int; fractional or exponent → float
  | { $float: number } // integral float, e.g. 2.0
  | string
  | boolean
  | null
  | Data[]
  | { $cls: string; $id?: number; [attr: string]: Data } // object (expectations, module cases, a Module page's arguments)
  | { [key: string]: Data }; // dict; int keys are written "$int:3"
```

### Converting to and from values

`toValue(data, heap)` turns `Data` into a `Value`, and allocates a heap
entry for every list, dict, and object it meets. `toData(value, heap)`
does the reverse.

`toData()` gives each object a `$id`, and it numbers objects in the order
it first reaches them. `toValue()` allocates one object per distinct
`$id`. So two references to one object, inside one value or across the
values that `toValue()` converts with one heap, still point at one object
after `toValue()`.

When an object refers back to itself through a cycle, `toData()` writes
the inner reference as `{ $cls, $id }` and nothing more.

When an object appears twice, `toData()` writes it in full both times,
under the same `$id`, rather than as a reference, so two `Data` values can
be compared as they stand.

### Canonical form

Every program file and challenge file holds `Data` in canonical form:

- Every number is finite.
- Every integral number lies in the int range (Run-time values).
- An integral float is written `{ $float: n }`.
- An `$int:` key is an integer in that range, spelled as Python spells
  it.

`$int:-0` is rejected because `-0` and `0` are one int in Python, so with
both spellings a key could miss a lookup that CPython makes, or fail to
convert back to itself. `$int:0` is canonical, and `$int:-0` is not.

### Faults that `migrate()` rejects

`migrate()` reads a stored or imported program (Storage). It rejects a
field that the block's definition wouldn't make (`fieldsError`;
`blocks.md`, The block definition) and an attribute default that isn't
canonical `Data`, and it reports the path of the fault.

`migrate()` and `validate()` catch different faults, depending on who
fixes the fault and where. `validate()` reports the faults that an edit
can produce, and the learner fixes each of those on its node. Some faults
can only come from editing the file by hand:

- a block of an unknown type
- a block whose definition's `shape` is `stmt` where an expression
  belongs, or one whose `shape` is `expr` where a statement belongs
- an input of an unknown kind
- a missing field
- a field that the block's definition wouldn't make
- a `Data` value that isn't canonical
- an expression whose `name` slot holds `""` (`blocks.md`, The block
  definition, Slots)
- a draft that stands where no field edits one text, a draft beside
  other items of an `exprs` slot, or a draft whose text isn't one line
  (Expressions, Drafts)

`migrate()` rejects a file with one of those faults, so `validate()` never
reads a field that `fieldsError` checks. `migrate()` rejects the file
because there is no node to fix those faults on. An expression whose
`name` slot holds `""` is rejected although it has a node, because
nothing there would show the fault: a field and a chart node write it as
no text.

### Classes and objects before `new` exists

A program holds no class and `Data` holds no object, because no
registered block definition constructs an object yet. Until a `new` block
definition exists:

- `migrate()` rejects a class, and an input of the kind `object`.
- `pnpm check` rejects a `$cls` in a challenge file, and a class name in
  its `defines`.

`migrate()` and `pnpm check` each report the path of the fault.

Until then, only a hand-written file can hold a class or an object.
`migrate()` and `pnpm check` reject such a file rather than read what
they can, because reading it would need code for identity, cycles,
constructors, and attribute defaults that no learner reaches. Rejecting
it also keeps a `$cls` record from passing as a dict.

## Run-time values

During a run, a value is a `Value`, and every list, dict, and object lives
on the heap:

```ts
export type Value =
  | { t: "int"; v: number }
  | { t: "float"; v: number }
  | { t: "str"; v: string }
  | { t: "bool"; v: boolean }
  | { t: "none" }
  | { t: "list"; ref: HeapId }
  | { t: "dict"; ref: HeapId }
  | { t: "obj"; ref: HeapId };
export type HeapId = number;
export type HeapEntry =
  | { type: "list"; items: Value[] }
  | { type: "dict"; entries: Map<string, Value> } // "i:3" for int 3, "s:ab" for str "ab"
  | { type: "obj"; cls: Name; attributes: Map<Name, Value> };
export type Heap = Map<HeapId, HeapEntry>;
```

`int` and `float` are distinct.

### Int range

An `int` is an integer of magnitude at most 2^53 − 1, because a double
rounds 2^53 + 1 to 2^53, so an `int` of 2^53 could be a wrong value that
looks right. `9007199254740991 + 2` is such a value.

A literal or a `Data` number beyond that range is rejected (`parser.md`;
Data), not run as a `float`, for two reasons:

- CPython runs the emitted `raw` as the exact int, so the chart, the
  `Python` tab, and the run would show three different numbers with no
  message.
- `JSON.parse` rounds a `Data` number before any check sees it.

When an operation's result is an integer outside that range, the
operation gives a `float`, because the learner can see this difference
from Python, while a wrong `int` wouldn't show.

## Statements

A statement is one of these types:

```ts
type S = { id: NodeId; caption?: string }; // Captions
export type Stmt =
  | (S & { type: "assign"; target: Expr; value: Expr })
  | (S & { type: "if"; cond: Expr; then: Stmt[]; else: Stmt[] })
  | (S & { type: "each"; var: Expr; values: Expr; body: Stmt[] })
  | (S & { type: "while"; cond: Expr; body: Stmt[] })
  | (S & { type: "break" })
  | (S & { type: "continue" })
  | (S & { type: "print"; args: Expr[] })
  | (S & { type: "return"; value?: Expr })
  | (S & { type: "expr"; expr: Expr })
  | (S & { type: "swap"; a: Expr; b: Expr });
```

A compound statement is a branch or a loop: a statement that holds a
region in a slot of role `body` (`blocks.md`, Slots).

### Targets

A target is an expression that names where a value is stored: a `var`,
an `index`, a `key`, or an `attribute`. Each of these is a block
definition that declares `locate` (`blocks.md`, The block definition).

A `target` slot holds one target, or a draft (Expressions, Drafts).
`migrate()` rejects any other expression in a `target` slot. Text typed
into a target's field that writes no target stays a draft (`editor.md`,
Targets).

A separate target type was rejected because Python reads a target as an
expression in store position, and because a second type would repeat each
rule of the expression in the emitter, the chart, and every traversal.
`nums[j] = …` is such a target.

## Expressions

An expression is one of these types:

```ts
type E = { id: NodeId };
export type Expr =
  | (E & { type: "draft"; text: string }) // text typed into a slot that is no value yet (Drafts)
  | (E & { type: "num"; value: number; float: boolean; raw: string })
  | (E & { type: "str"; value: string })
  | (E & { type: "bool"; value: boolean })
  | (E & { type: "none" })
  | (E & { type: "var"; name: Name })
  | (E & { type: "binop"; op: BinOp; left: Expr; right: Expr })
  | (E & { type: "unop"; op: "neg" | "not"; operand: Expr })
  | (E & { type: "index"; list: Expr; index: Expr })
  | (E & { type: "key"; dict: Expr; key: Expr })
  | (E & { type: "attribute"; obj: Expr; attr: Name })
  | (E & { type: "list"; items: Expr[] })
  | (E & { type: "dict"; entries: Array<{ key: Expr; value: Expr }> })
  | (E & { type: "new"; cls: Name; args: Expr[] })
  | (E & { type: "call"; fn: Name; args: Expr[] })
  | (E & { type: "method"; obj: Expr; name: Name; args: Expr[] });
export type BinOp =
  | "+"
  | "-"
  | "*"
  | "/"
  | "//"
  | "%"
  | "**"
  | "=="
  | "!="
  | "<"
  | "<="
  | ">"
  | ">="
  | "and"
  | "or"
  | "in";
```

`num.raw` is the literal's source text, and the emitter writes it. When
`raw` contains `.`, `e`, or `E`, `float` is true.

### Drafts

A draft is the text typed into a field (`editor.md`, Block editor) that
is no value yet: text that doesn't parse (`parser.md`), or, in a
`target` slot, text that parses as no target (Statements, Targets). A
draft holds `{ type: "draft", text }`, with the text as typed
(`editor.md`, Value line).

Three alternatives were rejected:

- keeping the text only in the editor, with the slot left empty, because
  the text would be lost when the field is left, and the chart and undo
  would disagree with the field
- storing the text of every slot and parsing its value from it, because
  every consumer of a program, from the interpreter to `migrate()`, would
  then read through the parser, while a draft is one expression
- `Expr | null` for a slot still to fill, because it would spread null
  checks through every block definition and the emitter, while a `draft`
  type keeps `Expr` a closed union

An empty slot is a slot that still needs filling: a slot whose draft has
no text.

In a program, a draft stands only where a field edits one text
(`editor.md`, Block editor):

- in a statement's slot: an `expr` or `target` slot holds it as its
  value, and an `exprs` slot as its only item, when the slot's text
  doesn't parse as its values separated by commas
- in the `obj` slot or an argument of a method whose lines a statement
  shows (`blocks.md`, Methods), which holds it as its value

No other expression holds a draft, because no field edits one of its
slots alone. For example: the arguments of the `range` call in a loop's
values hold no draft, because the loop's field edits the values as one
text.

Each consumer handles a draft in its own way:

- `validate()` reports every draft (Validation): one with no text as
  `E_EMPTY_SLOT`, one whose text doesn't parse by
  the error that parsing it gives (`parser.md`, Errors), and one in a
  `target` slot whose text parses as `E_NOT_TARGET`.
- `migrate()` reads a draft whose text is a value of its slot as that
  value, because a later release can register what the text names, and
  rejecting the draft would discard the learner's program. For example: a
  draft `nums.pop()` stored before `pop` was registered.
- `migrate()` reads a draft with no text as no value in an optional slot,
  and as no item in an `exprs` slot, as a field with no text holds them
  (`editor.md`, Block editor).
- `migrate()` names a loop's variable that still holds a draft (Edits,
  Loop variables).
- `migrate()` rejects any other draft that no edit makes (Data, Faults
  that `migrate()` rejects).
- `create()` fills with a draft with no text every `expr` and `target`
  slot that it gives no value and that isn't `optional`. For example: a
  new `assign`'s target and value are empty slots.
- `create()` gives a statement's `exprs` slot no item, as a field with no
  text holds it. For example: a new `print` writes `print()`.
- What an expression's `create()` makes only gives the text that a choice
  writes, in the value list or in the block menu (`editor.md`, Value
  list, Choosing), except a method that declares `statement`: the block
  menu inserts its block as `create()` makes it, with its `obj` and its
  arguments empty slots (`blocks.md`, Methods).
- The emitter writes its text, or `...` when it has none (`emitter.md`,
  Expressions).
- The chart writes its text, or its hint when it has none (`blocks.md`,
  Notation, Drawing).
- The interpreter never executes it.

## Flow graph

The flow graph of a routine is its chart nodes, the edges between them,
and the regions that nest them. The chart draws it (`chart.md`), and the
runner walks it (`interpreter.md`, Runner), so the chart draws exactly
the chart nodes and edges that a run can take.

```ts
export type FlowGraph = { nodes: ChartNode[]; edges: FlowEdge[]; region: FlowRegion };
export type ChartNodeId = number; // the chart node's place in the graph's order
export type ChartNode = {
  id: ChartNodeId;
  block: NodeId | null; // the block it belongs to (`chart.md`, Shapes)
  part: "start" | "input" | "end" | "stmt" | "cond" | "check" | "take" | "top" | "merge" | "exit";
  shape: "terminal" | "input" | "box" | "diamond" | "junction";
};
export type FlowEdge = { from: ChartNodeId; to: ChartNodeId; label?: "yes" | "no"; back?: true };
export type FlowRegion = FlowPart[];
export type FlowPart =
  | { node: ChartNodeId } // a box
  | { branch: { cond: ChartNodeId; yes: FlowRegion; no: FlowRegion; merge?: ChartNodeId } } // merge: absent when both regions end in a jump
  | { loop: { top: ChartNodeId; check: ChartNodeId; take?: ChartNodeId; body: FlowRegion; exit: ChartNodeId } };
```

`toFlowGraph(program, routine)` builds the graph of one routine, once
per `Program`, as `validate()` runs once per `Program`.

### Chart nodes

A routine's graph holds these chart nodes, in this order:

1. `Start`, a terminal
2. on `main`, one Input chart node per input (`chart.md`, Input chart
   nodes)
3. the chart nodes of the routine's statements, in program order, each
   compound statement's own chart nodes before those of its regions
4. `End`, a terminal

Each statement gives the chart nodes that its block definition's `flow`
states (`blocks.md`, Flow), and a statement without `flow` gives one box.
Its `part` names what the chart node is:

- `stmt`: a statement's box
- `cond`: the diamond of a branch or a `while`
- `check` and `take`: a loop over values' check and take
- `top`: the junction above a loop's diamond, where its back edges join
- `merge`: the junction below a branch, where its regions join
- `exit`: the junction below a loop, where its `No` edge and its
  `break` edges join

A chart node's id is its place in that order, so two builds of one
program give the same ids. An id built from the block's node id and a
suffix, such as `<id>:init`, was rejected, because a reader would then
parse a string for the block and the part that the chart node holds as
fields.

### Edges

The edges of a graph join:

- `Start` to the first Input chart node, and each Input chart node to the
  next
- the last Input chart node, or `Start` where the routine has none, to
  the first part of the routine's region, or to `End` where the region is
  empty
- each part of a region to the next part, and the last part of a
  region to what follows the region
- a branch's diamond to the first chart node of `yes` by `Yes`, and of
  `no` by `No`, or to the merge when the region is empty
- a loop's top to its diamond or check, the diamond or check to the
  first chart node of its body, or to its take, by `Yes`, and to its
  exit by `No`
- the last chart node of a loop's body, or its take when the body is
  empty, to its top, by a back edge; a `while` with an empty body joins
  its diamond to its top, by a back edge labeled `Yes`
- a `break` to the exit of the innermost loop around it, a `continue` to
  that loop's top by a back edge, and a `return` to `End`

A region ends in a jump when its last part is a jump's box, or a branch
whose two regions end in a jump. A box of a jump has no edge to the part
after it, and a region that ends in a jump has none to what follows it.
A branch whose two regions end in a jump has no merge, because no edge
would reach it, and the chart would draw a junction that no run passes.

A `break` or a `continue` outside every loop counts as no jump, so its
box joins the next part, or what follows its region, as any other box
does.

Each junction and each box has at most one edge out, and only a diamond
or a check has two. So the edges between two chart nodes that a run
visits one after the other are one path, which the diamond's answer
chooses.

### Regions

The graph keeps the regions of the program (Program): `region` is the
routine's region, and each branch and loop holds its regions. A graph of
chart nodes and edges alone was rejected, because the chart lays a
branch's two regions side by side and a loop's body in its lanes
(`chart.md`, Shapes), so it would have to find the regions again from
the edges.

## Semantics

This section states what each operation does at run time. Each heading
names the block definition whose test holds one test per rule under it,
with the rule's example. `semantics.test.ts` tests the rules under Values
and the run.

### Operators (`binop`)

| Rule | Example |
| --- | --- |
| `int ∘ int` is `int` for `+ - * // % **` (non-negative exponent); `/` is `float` | `7 // 2 → 3`, `4 / 2 → 2.0` |
| any `float` operand → `float` | `1 + 2.0 → 3.0` |
| a power with a `float` operand or a negative exponent is the `float` nearest its exact value, and of two equally near, the one whose last bit is even | `1000 * 1.05 ** 10 → 1628.894626777442` |
| `//` floors; `%` takes the divisor's sign | `-7 // 2 → -4`, `-7 % 2 → 1` |
| division or modulo by zero → `E_DIV_ZERO` | `1 / 0` |
| `0` or `0.0` to a negative power → `E_DIV_ZERO` | `0 ** -1` |
| `+` on two `str` concatenates; `str` with a number → `E_TYPE` | `"a" + "b" → "ab"` |
| ordering between a number and a `str` → `E_TYPE` | `1 < "a"` |
| `==`: numbers by value (`1 == 1.0`), a `bool` and a number as `0` or `1` and the number, strings by value, lists and dicts structurally, objects by identity | `True == 1 → True` |
| `and` / `or` short-circuit and return the deciding operand | `0 or 5 → 5` |
| `in`: list membership by `==`; dict key membership; `str` substring | `"bc" in "abcd" → True` |

A power with a `float` operand or a negative exponent is the `float`
nearest its exact value, because CPython leaves a power's last digit to
the C library's `pow()`, and the nearest value is the one that a
correctly rounded `pow()` gives on every platform. JavaScript's `**` was
rejected, because it misses the nearest value far more often than
CPython's `pow()` on Linux does. For example: `0.9 ** 4` is `0.6561` in
CPython, and `0.6561000000000001` with `**`.

The last digit of a power differs from CPython on Linux where its
`pow()` misses the nearest value, which happens only where the exact
power lies at or very near a midpoint between two floats. For example:
CPython on Linux prints `3.0 ** 34` as `1.667718169966657e+16`, and the
interpreter prints `1.6677181699666568e+16`, the neighbor with the even
last bit of the exact `16677181699666569`.

`==` accepts a `bool`, as Python does, although arithmetic and ordering
refuse one (`interpreter.md`, Errors). It accepts one because `==` and
`in` never fail, so a stricter `==` would answer differently from the
emitted Python with no message.

### Loops (`each`)

| Rule | Example |
| --- | --- |
| the check evaluates `values` once, at the visit that enters the loop | |
| `values` that aren't a list or a text, and aren't a `range` call that the loop's values hold → `E_LOOP_VALUES` | `for x in 5` |
| a list gives `list[0]`, `list[1]`, …, and each check reads the list's length, as Python does, so changing the list inside the loop changes the passes | appending in the body adds a pass |
| a text gives its characters in order | `for x in "ab"` gives `"a"`, then `"b"` |
| a `range` call that the loop's values hold gives its numbers one at a time, without building a list (`interpreter.md`, Block definitions, `iterate`) | |
| each take finds its target's place again and stores the check's value there | `for nums[k] in range(3)` with a body `k ← 1`, `k = 0`, and `nums = [9, 9]` → `nums = [0, 2]` |

A loop over a list reads the live list, not a snapshot, because a
snapshot would run a body that changes the list differently from the
emitted Python, with no sign of it.

A loop finds its target's place again at each pass, because Python
assigns its target at each pass. Finding the place once, before the first
pass, was rejected, because a body that changes the target's position
would then store into a place that the emitted Python no longer writes.

Every other difference from Python, except the int range (Run-time
values, Int range) and the last digit of a power (Operators), is
stricter and ends in an error:

- A `bool` isn't a number.
- Recursion stops at 200.
- A name that isn't visible before a compound statement, that the
  statement assigns on some paths and not on every path, and that is read
  after it, gives `E_DECLARE_FIRST` (Scope, Declaring a name before a
  compound statement), where Python fails only on a run that takes a path
  without the assignment.
- A loop's variable read outside its loop gives
  `E_LOOP_VARIABLE_OUTSIDE` (Scope, Visibility).
- A variable that shares its name with a loop's variable of its routine
  gives `E_DUPLICATE_NAME` (Scope, Names a definition can't take).
- A loop over a dict gives `E_LOOP_VALUES` (Loops), where Python takes
  its keys.
- A `range` of more than 1,000,000 values outside a loop's values
  gives `E_RANGE_SIZE` (Ranges).

### Ranges (`call:range`)

| Rule | Example |
| --- | --- |
| `range(stop)`, `range(start, stop)`, and `range(start, stop, step)` give the `int`s from `start` (0 when absent) up to `stop`, `stop` left out, by `step` (1 when absent); a negative `step` counts down | `range(3)` → `[0, 1, 2]`, `range(5, 0, -2)` → `[5, 3, 1]` |
| an argument that isn't an `int` → `E_VALUE` | `range(1.0)` |
| `step` 0 → `E_RANGE_STEP` | `range(1, 5, 0)` |
| outside a loop's values, `range` gives a new list | `print(range(3))` prints `[0, 1, 2]` |
| a `range` of more than 1,000,000 values outside a loop's values → `E_RANGE_SIZE` | `range(10000000)` |

An argument that isn't an `int` gives `E_VALUE`, as a value that `abs`
or `len` doesn't take does, because the message names the one argument
and its type (`interpreter.md`, Errors). `E_TYPE`, as a bound of
`randint` gives, was rejected, because its message names two operands,
and `range` takes one to three.

A `range` outside a loop's values stops at 1,000,000 values, because
building its list emits no event, so the event limit alone would let one
`range` hold the page. It stops with `E_RANGE_SIZE` rather than
`E_EVENT_LIMIT`, because its message names the `range` and the count it
gives, while the message of `E_EVENT_LIMIT` names only the causes a run
may have (`run.md`, Starting a run).
Allowing `range` only as a loop's values was
rejected, because Python allows it anywhere.

### Lists (`swap`, `method:copy`, `method:append`, `method:insert`)

| Rule | Example |
| --- | --- |
| `a ↔ b` runs as `a, b = b, a`: `b`'s place is found and its value read, then `a`'s; then `a`'s place is found again and written, then `b`'s | `nums[0] ↔ nums[2]` on `[1, 2, 3]` → `[3, 2, 1]`; `i ↔ nums[i]` with `i = 0`, `nums = [1, 9]` → `i = 1`, `nums = [1, 0]` |
| `copy()` copies one list level | |
| `append(x)` adds `x` after the last item | `nums.append(5)` on `[1, 2]` → `[1, 2, 5]` |
| `insert(i, x)` adds `x` before the item at `i`; a negative `i` counts from the end; an `i` past either end adds `x` at that end | on `[1, 2]`: `nums.insert(-1, 5)` → `[1, 5, 2]`, `nums.insert(9, 5)` → `[1, 2, 5]`, `nums.insert(-9, 5)` → `[5, 1, 2]` |
| an `insert` position that isn't an `int` → `E_TYPE`, as a list index | `nums.insert(1.0, 5)` |
| `append` or `insert` on a value that isn't a list → `E_VALUE` | `n.append(5)` with `n = 3` |

An `insert` position that isn't an `int` gives `E_TYPE`, as a list index
does (Values and the run), because the position is an index into the
list. `E_VALUE`, as an argument of `range` gives, was rejected, because
its message names the type that the method can't be used on, so
`insert cannot be used on float` would read as if the list were the
float.

A receiver that isn't a list gives `E_VALUE`, which names the method and
the receiver's type. `E_ATTRIBUTE`, as Python's `AttributeError`, was
rejected, because an attribute belongs to an object (Objects), while the
learner calls a method on a list.

### Calls (`call`, `print`, `call:randint`)

| Rule | Example |
| --- | --- |
| a call of a program function is positional with exact arity (validated); no `return` → `None`; depth > 200 → `E_RECURSION` | |
| `print` joins args with one space using Python `str()`: `True`, `None`, `2.0`, `[1, 2]`, `{'a': 1}`, `Value(data=2.0, grad=0.0, prev=[], op='')` | |
| `randint(a, b)` (inclusive, `int`) draws from mulberry32 seeded per run | |
| `randint(a, b)` with `a > b` → `E_EMPTY_RANGE` | `randint(5, 1)` |
| `randint(a, b)` with a bound that isn't an `int` → `E_TYPE` | `randint(1.0, 2)` |

A bound of `1.0` is rejected too, because CPython 3.12 and later raise
`TypeError` for any `float` bound, and `pnpm check` requires that version.

### Objects (`new`, `attribute`)

| Rule | Example |
| --- | --- |
| `new C(args)` sets every attribute to a fresh copy of its default, then assigns args in attribute order; too many args → `E_ARITY` | |
| `o.f` without attribute `f` → `E_ATTRIBUTE` | |
| `v.f` where `v` isn't an object → `E_ATTRIBUTE`, with the type name of `v` as `cls` | `n.x` with `n = 3` |
| an attribute default is a number, string, boolean, `null`, `[]`, or `{}` | |

A value that isn't an object fails with `E_ATTRIBUTE`, not `E_TYPE`,
because the fault is an attribute it doesn't have. `E_TYPE` would name a
second operand where there is none.

### Values and the run (`src/runtime`)

| Rule | Example |
| --- | --- |
| false values: `0`, `0.0`, `""`, `[]`, `{}`, `None`, `False` | |
| list index is `int`, else `E_TYPE`; negative counts from the end; out of range → `E_INDEX` | `[1,2][-1] → 2` |
| dict keys are `int` or `str`, else `E_TYPE`; missing key → `E_KEY` | |
| lists, dicts, objects are references; assignment copies the reference | |
| a run stops with `E_EVENT_LIMIT` after 1,000,000 events | |

## Scope

Scope states what one variable is, where a name becomes visible, which
names a definition can't take, and how a call finds what it names.

### Variables

A variable is one of four things:

- an input of `main`
- a parameter of a function
- a loop's variable
- a name that an assignment of a routine declares

Each loop over values has its own variable, even when two loops of one
routine give it the same name (Edits, Loop variables). For example: two
loops one after another, each with a variable `i`, have two variables.

Every other binding of a name in a routine is one variable: the
routine's input or parameter of that name, or else the variable that the
routine's assignments of the name declare. For example: two assignments
of `total` in `main` set one variable.

A program stores a variable as its name, and no id of the variable,
because a value line holds Python text (`editor.md`, Value line), and a
text must parse the same whatever the program holds. Two alternatives
were rejected:

- a `var` that holds the id of a variable that its routine holds, because
  a text would then parse to different ids in different programs, or
  every expression would keep its text beside it, which Expressions,
  Drafts, rejects
- a list of declared variables in each routine, each with a kind and a
  first value, because the emitted Python declares no variable, so the
  learner would take a step for every variable that the `Python` tab
  doesn't show, and a parameter and a loop's variable over a list would
  still have no kind (Kinds)

### Visibility

A name becomes visible at one of three places:

- its first `assign`, or the first compound statement that assigns it on
  every path (Declaring a name before a compound statement)
- the loop over values that introduces it as its variable
- the function that takes it as a parameter

A name stays visible to the end of its region and in the regions inside
it, except a loop's variable, which is visible only inside the loop's
body, as the variable of JavaScript's `for (let i …)` is. Keeping it
visible after the loop, as Python does, was rejected, because loops one
after another share the name that the application gives (Edits, Loop
variables), so a read after a loop would read whichever loop of the name
ran last.

A `target` slot that `binds` (`blocks.md`, The block definition) declares
the variable that its target names, and it doesn't read that variable.
The slots of `assign` and `each` bind; `swap`'s slots don't.

Two kinds of target read their expressions before the value is stored:

- an item, a key, or an attribute in a binding slot
- every target of a slot that doesn't bind

The loop reads its values before the variable exists.

A function sees only its parameters and its body.

An attribute default sees nothing.

### Declaring a name before a compound statement

A name that a compound statement assigns becomes visible after the
statement, in the region that holds it, when the statement assigns the
name on every path:

- An `if` assigns a name on every path when each of its two regions
  either assigns the name or ends in a jump (Flow graph, Edges). A region
  assigns a name when one of its statements does: an `assign` of the
  name, or a compound statement that assigns it on every path.
- An `if` with an empty `else` assigns a name on no path through its
  `else`.
- A loop never assigns a name on every path, because its body can run
  zero times.

A region that ends in a jump never runs the statement after the `if`,
because the run leaves the function or the loop there, so it needn't
assign the name. For example: in a function, an `if` whose `then` sets
`result` and whose `else` holds only `return` lets `print(result)` follow
it.

A name that isn't visible before a compound statement, that the statement
assigns on some paths and not on every path, and that is read after it,
gives `E_DECLARE_FIRST`, because the emitted Python fails with
`NameError` on a run that takes a path without the assignment. For
example: `for i in range(n)` with the body `last = i`, and then
`print(last)`, fails so when `n` is 0.

A name that is visible before a compound statement stays visible after
it, whatever the statement assigns. For example: `total = 0`, a loop
whose body assigns `total`, and then `print(total)` give no diagnostic.

The `compound` of `E_DECLARE_FIRST` is the first statement before the
read, in the read's region or a region around it, that assigns the name
on some paths while the name isn't visible, so the assignment that
`hoistAssign` inserts comes before every one of them.

`hoistAssign` fixes it by inserting `name = <default of the same type>`
before the compound statement, and it takes the default from the first
assignment to the name inside that statement:

- `num` → `0`, or `0.0` when the number is a float
- `str` → `""`
- `bool` → `False`
- `list` → `[]`
- `dict` → `{}`
- any other value → `None`

### Names a definition can't take

A variable can't take a name that one of these holds (Resolving a call;
`E_DUPLICATE_NAME`):

- a function of the program
- a class of the program
- a builtin
- a function or class of a module that the program uses

A variable can't take those names because the interpreter resolves calls
by name and runs such a program, while CPython doesn't. `count = 0` beside
`def count()` fails in CPython.

The parameters of one function are distinct.

A function can't take a builtin's name, because the builtin's registry key
would shadow the function.

A variable that an assignment or a parameter declares can't take the name
of a loop's variable in its routine, and a loop's variable can't take the
name of an input or of a loop around it (`E_DUPLICATE_NAME`). Two
alternatives were rejected:

- letting a loop's variable hide another variable of its name, as
  JavaScript does, because Python keeps one variable per name in a
  function, so the two would be one variable
- letting a variable take a loop's name where the loop hides nothing,
  because the name that a loop takes would then depend on where its
  routine's assignments sit, and moving such an assignment above the loop
  would make the loop hide it

For example: `i = 10` after a loop of `i` gives `E_DUPLICATE_NAME`,
although the loop hides no variable.

When a function and a loop's variable share a name, the function reports
`E_DUPLICATE_NAME` and the loop doesn't, because the learner names the
function and can't rename the loop's variable (Edits, Loop variables).

### Resolving a call

A `call` or a `new` resolves its name in this order:

1. a function or class of the program
2. a learner module
3. a built-in module
4. a builtin of `blocks.md`

So a program definition shadows every module, and a learner module shadows
a built-in module of the same name (`modules.md`, Schema).

When two modules that the program uses both define a name, a call of that
name gives `E_DUPLICATE_NAME`.

## Validation

`validate(program): Diagnostic[]` runs after every edit and before every
run. A `Diagnostic` is `{ nodeId, code, params, fix?: "hoistAssign" }`.
`validate()` reports these codes:

| Code               | Condition                                                   | params                    |
| ------------------ | ----------------------------------------------------------- | ------------------------- |
| `E_UNDEFINED`      | a name not visible (Scope)                                  | `name`                    |
| `E_DECLARE_FIRST`  | a name not visible before a compound statement that assigns it on some paths and not on every path, read after it (Scope) | `name`, `compound` |
| `E_LOOP_VARIABLE_OUTSIDE` | a name not visible that a loop of its routine has (Scope, Visibility) | `name` |
| `E_BAD_NAME`       | a name that breaks Identifiers                              | `name`                    |
| `E_DUPLICATE_NAME` | a name taken twice (Program; Scope)                         | `name`                    |
| `E_BREAK_OUTSIDE`  | `break`/`continue` outside a loop                           |                           |
| `E_RETURN_OUTSIDE` | `return` in `main`                                          |                           |
| `E_ARITY`          | wrong argument count                                        | `name`, `expected`, `got` |
| `E_UNKNOWN_CALL`   | unknown function, module function, builtin, method, or class | `name`, and for a draft `position` |
| `E_EMPTY_SLOT`     | a draft with no text (Expressions, Drafts)                  |                           |
| `E_PARSE_SYNTAX`   | a draft whose text doesn't parse (`parser.md`, Errors)      | `position`                |
| `E_PARSE_CHAIN`    | a draft whose text chains a comparison (`parser.md`, Errors) | `position`               |
| `E_NOT_TARGET`     | a draft in a `target` slot whose text parses (Expressions, Drafts) |                    |
| `E_DEFAULT`        | an attribute default that Semantics, Objects doesn't allow  | `attr`                    |
| `E_DUPLICATE_ID`   | two nodes share a node id (Program)                         |                           |

No other variable of a routine takes a loop's name (Scope, Names a
definition can't take), so a read of that name where no variable of it is
visible is a read outside the loop. It gives `E_LOOP_VARIABLE_OUTSIDE`
rather than `E_UNDEFINED`, because the message of `E_UNDEFINED` says that
the variable has no value yet, while the loop gives it one in its body.

Such a read gives `E_LOOP_VARIABLE_OUTSIDE` even where an assignment
inside an earlier compound statement takes the loop's name too, which
reports `E_DUPLICATE_NAME`. It doesn't give `E_DECLARE_FIRST` there,
because the fix `hoistAssign` would insert one more variable of the loop's
name.

`findPlacementError(program, stmts, place)` gives the `E_BREAK_OUTSIDE`
or `E_RETURN_OUTSIDE` that a run of statements of one region, or a
statement inside them, would add at a place, and nothing when they add
none. It leaves out a diagnostic that the statement already gives where
the program holds it, because a drop refuses only a diagnostic that it
produces (`chart.md`, Editing on the chart, Dragging). It reads the place's loops and routine and the loops
among the statements, without building the program that holds them
there. The block menu and a drag both ask it (`editor.md`, Block menu;
`chart.md`, Editing on the chart, Dragging), so one rule places a block,
and a drag can ask it for every connector it passes.

## Edits

`edit.ts` exports pure functions that return a new `Program`:
`insertStmt`, `moveStmt`, `removeStmt`, `duplicateStmt`, `setExpr`,
`removeExpr`, `renameName`, `setCaption`, `addFunction`, `removeFunction`, `addClass`,
`removeClass`, `setAttributes`, `setParams`, and `hoistAssign`.

Every edit keeps node ids unique.

### Renaming

`renameName` renames one variable or one function, as one edit:

- A variable of `main` changes at every expression that names it in
  `main`, and nowhere else: each read, each assignment's target, and each
  `swap`'s target.
- A parameter or a variable of a function changes at every expression
  that names it in that function, and in the function's parameters for a
  parameter.
- A function changes at its definition and at every call of it, in every
  routine.

Which expressions name one variable follows Scope, Variables, so a
variable of `main` and a parameter of the same name in a function stay
apart. For example: renaming `main`'s `x` to `total` leaves a function
`f(x)` as it is.

A rename to a name that another variable of the routine holds makes the
two one variable, because a routine has one variable per name (Scope,
Variables).

One undo restores the names that a rename changed (History).

A rename of a variable refuses a new name that breaks Identifiers, or
that Scope, Names a definition can't take, refuses to a variable. For
example: a builtin's name, or the name of a loop's variable of the
routine.

A rename of a function refuses a new name that breaks Identifiers, or
that another function, a class, an input, or a builtin holds (Program;
Scope, Names a definition can't take). It also refuses the name of a
function or class of a module that the program uses, because a program
definition shadows every module (Resolving a call), so each call of the
module's function would then call the renamed one.

An input keeps its name, because the chosen case gives its value by that
name (`challenges.md`, Schema).

A loop's variable keeps the name that its loop gives it (Loop
variables).

### Statement positions

`insertStmt` and `moveStmt` take a statement position,
`Place = { parent: RegionParent; slot: "main" | "body" | "then" | "else"; index: number }`,
where `RegionParent = Routine | NodeId`. Its `parent` is a routine, or a
compound statement's node id.

`moveStmt` counts `index` in the destination region after it has removed
the moved statement, because the chart computes the drop indicator
on the list without the dragged block.

`hoistAssign(program, compound, name)` takes `compound`, the node id of a
compound statement, and inserts the assignment before that statement.
That node id is the `compound` that `E_DECLARE_FIRST` reports.

The other edits address nodes by node id. `setExpr` sets an `exprs` slot
to its items as a whole, because a field edits the slot as one text
(`editor.md`, Block editor).

`removeExpr` takes the value out of an optional `expr` slot, as a value
line with no text holds that slot (`editor.md`, Block editor).

### Loop variables

`insertStmt` and `moveStmt` name the variable of each loop of the
statement they place whose `target` slot declares `names` (`blocks.md`,
Slots), each loop before the loops inside it.

Such a variable takes the first of its names that a variable can take
(Scope, Names a definition can't take) and that none of these uses, so
its loop hides no other variable:

- a loop around it, or a loop inside it that keeps its name
- another variable of its routine: a parameter, an input, or a variable
  that an assignment declares
- a read in the loop's body of a name from outside the loop, other than
  a loop's variable visible at the read

For example: a loop inside a loop of `i` takes `j`.

A read of a loop's variable counts only through its loop, by the name
that loop holds after the edit. Counting the read by the name it holds
before the edit was rejected, because a loop inside a loop that the edit
renames would then avoid a name that no variable keeps. For example:
moving a loop of `j` out of a loop of `i`, when a loop of `k` inside it
reads `j`, names them `i` and `j`.

Loops one after another may share a name, because a loop's variable is
visible only inside the loop (Scope, Visibility).

A loop keeps an item that it stores into, and it keeps its variable when
its place leaves none of its names free.

Each use of a renamed variable changes with it: each read, and each
assignment of the variable inside the loop.

`setExpr` names a loop's variable again when the edit changes the names
that its block definition gives it, and only then. For example: values
changed from a list to `range(n)` turn `x` into `i`. Keeping the name
was rejected, because a loop over a range would then keep a name that
reads as one of a list's values (`blocks.md`, Slots).

`migrate()` names a loop's variable that holds a draft the same way,
because the learner can't fill or fix the variable in the block editor
(`editor.md`, Block editor).

A loop's variable that a program holds with a name keeps it when
`migrate()` reads the program. Renaming it was rejected, because opening
a program would then change what its statements read.

Validation reports a stored name that breaks the rules of Scope.

### History

History keeps the last 100 programs for undo and redo. Opening a program
starts an empty history.

Consecutive changes that the learner types into one field of the block
editor form one entry, because a typed value changes the chart with every
key. Two alternatives were rejected:

- An entry per key would spend the 100 entries on one word.
- An entry made only on leaving the field would keep the chart behind the
  editor.

## Storage

A program persists in the browser, and the learner can export a
Playground program as a file and import it again.

### Where a program is stored

A program persists to the `localStorage` key
`algoflow:program:<challengeId | playground id>`. The key holds
`{ program, saved }`: the `Program` JSON, and the time of the program's
last save in milliseconds since the epoch. The time is kept beside the
program, not in `Program`, because `Program` would then carry it into
every export and challenge file.

The application saves a program 500 ms after the last edit, and at once
when the window loses focus or the browser hides the page. Focus decides,
not visibility, because two windows side by side are both visible while
the learner edits in one. It also saves at once when the learner leaves
the program for another page, because the Playground page then shows the
title and the time that storage holds.

A save writes a Playground program only while its key exists, so only
creating a Playground program adds its key. Otherwise a save that comes
after another window deletes the program would store it again.

When the window's `storage` event fires for the open program's key, the
application loads the stored program and empties the history, because
the history records edits to a program that storage no longer holds.
Reading storage when a window gains focus was rejected, because the
window can gain focus before the window it leaves has saved. When the key
then holds no program that `migrate()` accepts, the open program and its
history stay, because loading would replace the learner's program with an
empty one.

Loading another window's save drops this window's edit that waits for its
save, because that edit would write over the program just loaded.

When another window deletes the open Playground program, the window
shows the Playground page instead (`pages.md`, Pages and routes), because
it no longer saves the program's edits. Its address becomes `#/play`, so
that the address names the page the window shows.

When the application loads a program, it passes the stored program
through `migrate()`. It treats a rejected program, and a key that holds
any other form, as absent, so opening a problem then creates its program
(`challenges.md`, Opening and bundling).

A Zustand `persist` wrapper was rejected because it doesn't suit one key
per program, and because `migrate()` must check whatever storage returns.

A loaded program takes the `challengeId` and the `inputs` of its
challenge. A Playground program has neither.

### Export and import

Only a Playground program is exported and imported. Two alternatives were
rejected:

- `Export` on the Problem page would write a program that reads the
  problem's inputs, which a Playground program doesn't have, so the file
  would import as a program that doesn't run.
- `Import…` on the Problem page would replace the problem's program with
  any program file, even one of another problem. It would serve only a
  learner who carries an answer to another computer, who submits there
  again anyway, because progress stays in the browser that recorded it
  (`challenges.md`, Progress).

When the learner exports a program, the application writes
`<title>.algoflow.json` and embeds the modules the program uses
(`modules.md`, Operations).

When the learner imports a file, `migrate()` checks it. `migrate()` reads
a program of `version` 2, and a program of `version` 1 as these rules
turn it into one of `version` 2:

- a `for` of `var`, `start`, and `stop` becomes an `each` of the same
  `var` whose `values` are `range(start, stop)`
- when `start` or `stop` holds a draft, the `values` are a draft whose
  text is `range(<start>, <stop>)`, each written as its field writes it,
  because a call inside a field's value holds no draft (Expressions,
  Drafts)

It rejects any other `version`. It reads `version` 1 so that the programs
that learners stored or exported before the loop over values keep
opening, with the same loops and the same results.

### Playground programs

A Playground id is `play-` followed by a `NodeId`, so it can't read as a
challenge id.

The Playground page lists the program of each key that begins with
`algoflow:program:play-` (`pages.md`, Playground page), and leaves out a
key that counts as absent (Where a program is stored). A record that
listed the Playground programs beside their keys was rejected, because
every write had to change both, and a write that changed one alone left a
program with no row or a row with no program.

## Captions

A statement's `caption` is the learner's own one-line text for it
(`editor.md`, Captions). `setCaption` and `migrate()` both store a
caption the same way:

- trimmed
- with each run of spaces as one space
- absent, when the result is empty

`setCaption` also turns each line break into a space. `migrate()`
rejects a caption that isn't one line of text.

A statement's caption changes neither validation nor execution.

## Kinds

A kind is what the value list and the name list (`editor.md`, Value list;
Name list) know of a value before the program runs. The kinds are
`number`, `text`, `truefalse`, `none`, `list`, `dict`, and `object`.

A block definition's `yields` (`blocks.md`, The block definition) gives an
expression's kind from the kinds of the expressions inside it. An expression
whose kind can't be determined has none.

A variable's kind comes from every value that the program puts into it:

- for an input, the kind it declares
- for an assignment of it, the kind of the value that it stores (`stores`;
  `blocks.md`, The block definition)
- for a `swap` with the variable as one target, the kind of the other
  target
- for a loop's variable, the kind of each value that its `values` give:
  the `items` of a builtin's block definition, such as a number for
  `range(...)` (`blocks.md`, The block definition), or a text for a text
- for a parameter, the value of each call, which has no kind

A variable has a kind when every one of those values has one kind, and
that kind is the variable's. Otherwise the variable has none, because a
kind that one value has and another doesn't would offer the value list's
entries for a value that the variable doesn't always hold. Taking the
kind of the first assignment in program order was rejected for the same
reason. For example:

- `x = 0` and then `x = "a"` give `x` no kind.
- `best = None` and then `best = 5` give `best` no kind.
- A loop's variable over a list has no kind, because a list's items have
  none.

A variable whose values have two kinds other than `none` has a mismatch
of kinds. For example: `x = 0` and then `x = "a"`.

`None` beside values of one other kind is no mismatch, because a program
often holds `None` in a variable until it has a value. For example:
`best = None` and then `best = 5`.

A value can read variables, so the kinds of a routine's variables are
found together, in rounds. Each round decides each variable's kind, or
that it has none, from its values, by what the round before decided. A
value that reads a variable that no round has decided yet is left out of
that round. The rounds stop when a round changes no decision, and a
variable still undecided then has no kind. For example: `x = 0` and
then `x = x + 1` give `x` the kind of a number.

A round that would change a variable's kind to another kind decides that
it has none, because its values then have two kinds across the rounds.
So each variable's decision changes at most twice, and the rounds end.

## Verification

The tests of `src/lang` show three things:

- Every validation code has a failing and a passing case.
- Every edit keeps node ids unique.
- `migrate()` accepts a program of `version` 2, turns a program of
  `version` 1 into one, and rejects a malformed program with the path of
  the fault.
