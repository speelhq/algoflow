# Language

This file states the program model: how a program is stored as an AST,
how its values are written in files and held during a run, what each
statement and expression means, which names are visible where, which
faults validation reports, how a program is edited, and where it
persists.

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
  version: 1;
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
- an input of an unknown kind
- a missing field
- a field that the block's definition wouldn't make
- a `Data` value that isn't canonical
- an expression whose `name` slot holds `""` (`blocks.md`, The block
  definition, Slots)
- a draft that an expression holds, a draft beside other items of an
  `exprs` slot, or a draft whose text isn't one line (Expressions,
  Drafts)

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
  | (S & { type: "delete"; target: Expr })
  | (S & { type: "if"; cond: Expr; then: Stmt[]; else: Stmt[] })
  | (S & { type: "for"; var: Expr; start: Expr; stop: Expr; body: Stmt[] })
  | (S & { type: "foreach"; var: Expr; list: Expr; body: Stmt[] })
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

A draft is the text typed into a statement's slot that is no value of the
slot yet: text that doesn't parse (`parser.md`), or, in a `target` slot,
text that parses as no target (Statements, Targets). A draft holds
`{ type: "draft", text }`, with the text as typed (`editor.md`, Value
line).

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

In a program, only a statement's slot holds a draft: an `expr` or
`target` slot as its value, or an `exprs` slot as its only item, when the
slot's text doesn't parse as its values separated by commas. No
expression holds a draft, because a field edits one slot of a statement
as one text (`editor.md`, Block editor).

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
  new `for` starts at `0`, and its stop is an empty slot.
- `create()` gives a statement's `exprs` slot no item, as a field with no
  text holds it. For example: a new `print` writes `print()`.
- What an expression's `create()` makes only gives the text that a choice
  writes, in the value list or in the block menu (`editor.md`, Value
  list, Choosing).
- The emitter writes its text, or `...` when it has none (`emitter.md`,
  Expressions).
- The chart writes its text, or its hint when it has none (`blocks.md`,
  Notation, Drawing).
- The interpreter never executes it.

## Semantics

This section states what each operation does at run time. Each heading
names the block definition whose test holds one test per rule under it,
with the rule's example. `src/runtime/semantics.test.ts` tests
the rules under Values and the run.

### Operators (`binop`)

| Rule | Example |
| --- | --- |
| `int ∘ int` is `int` for `+ - * // % **` (non-negative exponent); `/` is `float` | `7 // 2 → 3`, `4 / 2 → 2.0` |
| any `float` operand → `float` | `1 + 2.0 → 3.0` |
| `//` floors; `%` takes the divisor's sign | `-7 // 2 → -4`, `-7 % 2 → 1` |
| division or modulo by zero → `E_DIV_ZERO` | `1 / 0` |
| `0` or `0.0` to a negative power → `E_DIV_ZERO` | `0 ** -1` |
| `+` on two `str` concatenates; `str` with a number → `E_TYPE` | `"a" + "b" → "ab"` |
| ordering between a number and a `str` → `E_TYPE` | `1 < "a"` |
| `==`: numbers by value (`1 == 1.0`), a `bool` and a number as `0` or `1` and the number, strings by value, lists and dicts structurally, objects by identity | `True == 1 → True` |
| `and` / `or` short-circuit and return the deciding operand | `0 or 5 → 5` |
| `in`: list membership by `==`; dict key membership; `str` substring | `"bc" in "abcd" → True` |

`==` accepts a `bool`, as Python does, although arithmetic and ordering
refuse one (`interpreter.md`, Errors). It accepts one because `==` and
`in` never fail, so a stricter `==` would answer differently from the
emitted Python with no message.

### Loops (`for`, `foreach`)

| Rule | Example |
| --- | --- |
| `for` iterates `start … stop-1`, bounds evaluated once, `int` only else `E_TYPE` | |
| `foreach` visits `list[0]`, `list[1]`, … and reads the list's length before each pass, as Python does, so changing the list inside the loop changes the passes | appending in the body adds a pass |
| each pass finds its target's place again and stores the pass's value there | `for nums[k] in range(3)` with a body `k ← 1`, `k = 0`, and `nums = [9, 9]` → `nums = [0, 2]` |

`foreach` reads the live list, not a snapshot, because a snapshot would
run a body that changes the list differently from the emitted Python, with
no sign of it.

A loop finds its target's place again at each pass, because Python
assigns its target at each pass. Finding the place once, before the first
pass, was rejected, because a body that changes the target's position
would then store into a place that the emitted Python no longer writes.

Every other difference from Python, except the int range (Run-time
values, Int range), is stricter and ends in an error:

- A `bool` isn't a number.
- Recursion stops at 200.
- A name that is first assigned inside a compound statement and read
  after it gives `E_DECLARE_FIRST` (Scope).
- A loop's variable read outside its loop gives
  `E_LOOP_VARIABLE_OUTSIDE` (Scope, Visibility).
- A variable that shares its name with a loop's variable of its routine
  gives `E_DUPLICATE_NAME` (Scope, Names a definition can't take).

### Lists (`swap`, `method:copy`)

| Rule | Example |
| --- | --- |
| `a ↔ b` runs as `a, b = b, a`: `b`'s place is found and its value read, then `a`'s; then `a`'s place is found again and written, then `b`'s | `nums[0] ↔ nums[2]` on `[1, 2, 3]` → `[3, 2, 1]`; `i ↔ nums[i]` with `i = 0`, `nums = [1, 9]` → `i = 1`, `nums = [1, 0]` |
| `copy()` copies one list level | |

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

Scope states where a name becomes visible, which names a definition can't
take, and how a call finds what it names.

### Visibility

A name becomes visible at one of three places:

- its first `assign`
- the `for` or `foreach` that introduces it as its variable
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
The slots of `assign`, `for`, and `foreach` bind; `delete`'s and `swap`'s
slots don't.

Two kinds of target read their expressions before the value is stored:

- an item, a key, or an attribute in a binding slot
- every target of a slot that doesn't bind

The loop reads its bounds, or the iterated list, before the variable
exists.

A function sees only its parameters and its body.

An attribute default sees nothing.

### Declaring a name before a compound statement

A name that is first assigned inside `then`, `else`, or a loop body, and
read after that compound statement, gives `E_DECLARE_FIRST`.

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
| `E_DECLARE_FIRST`  | a name first assigned in a compound statement and read after it (Scope) | `name`, `compound` |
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

## Edits

`edit.ts` exports pure functions that return a new `Program`:
`insertStmt`, `moveStmt`, `removeStmt`, `duplicateStmt`, `setExpr`,
`removeExpr`, `renameName`, `setCaption`, `addFunction`, `removeFunction`, `addClass`,
`removeClass`, `setAttributes`, `setParams`, and `hoistAssign`.

Every edit keeps node ids unique.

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

A program persists in the browser, and the learner can export it as a
file and import it again.

### Where a program is stored

A program persists to the `localStorage` key
`algoflow:program:<challengeId | playground id>`. The key holds the
`Program` JSON itself.

The application saves a program 500 ms after the last edit, and at once
when the window loses focus or the browser hides the page. Focus decides,
not visibility, because two windows side by side are both visible while
the learner edits in one.

When the window's `storage` event fires for the open program's key, the
application loads the stored program and empties the history, because
the history records edits to a program that storage no longer holds.
Reading storage when a window gains focus was rejected, because the
window can gain focus before the window it leaves has saved. When the key
then holds no program that `migrate()` accepts, the open program and its
history stay, because loading would replace the learner's program with an
empty one.
When another window deletes the open Playground program, the window
shows the Playground page instead (`pages.md`, Pages and routes), because
its next edit would save the program and list it again.

When the application loads a program, it passes the stored value through
`migrate()` and treats a rejected value as absent, so opening a problem
then creates its program (`challenges.md`, Opening and bundling).

A Zustand `persist` wrapper was rejected because it doesn't suit one key
per program, and because `migrate()` must check whatever storage returns.

A loaded program takes the `challengeId` and the `inputs` of its
challenge. A Playground program has neither.

### Export and import

When the learner exports a program, the application writes
`<title>.algoflow.json` and embeds the modules the program uses
(`modules.md`, Operations).

When the learner imports a file, `migrate()` checks it. `migrate()` reads
a program of `version` 1 and rejects any other `version`.

### Playground programs

A Playground id is `play-` followed by a `NodeId`, so it can't read as a
challenge id.

`algoflow:playground` holds `Record<string, { edited: number }>`, keyed by
Playground id: the time of each Playground program's last save, in
milliseconds since the epoch. The record lists exactly the Playground
programs in storage.

The time is kept in this record, not in `Program`, because `Program`
would then carry it into every export and challenge file.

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

A variable's kind is found in this order:

1. the kind its input declares
2. the kind of the value that its first assignment stores, in program
   order (`stores`; `blocks.md`, The block definition)
3. the kind that the block definition of a loop declares for the variable
   that the loop's binding target names (`declares`)

A `for` variable's block definition declares `number`. A parameter and a
`foreach` variable have no kind.

## Verification

The tests of `src/lang` show three things:

- Every validation code has a failing and a passing case.
- Every edit keeps node ids unique.
- `migrate()` accepts a program of `version` 1 and rejects a malformed
  program with the path of the fault.
