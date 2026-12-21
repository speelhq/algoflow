# Blocks

A block definition is one kind of statement or expression of the block
language. It declares its slots, its part of the flow graph, what its
visit does, the Python it emits, its text on the chart, and its entries
in the value list, and every other part of the application reads those
declarations. This file states what a block definition declares and
lists every block definition.

## The block definition

Every block definition is one file, `src/blocks/<key>.ts`, and the file
exports a `BlockDef`. A `:` in the key becomes `-` in the file name. For
example: `call-abs.ts`, `method-append.ts`.

```ts
export type BlockDef = {
  key: string;
  shape: "stmt" | "expr";
  category?: "output" | "variables" | "conditions" | "loops" | "lists" | "functions"; // the block menu's group of a statement that the menu lists, in menu order (`editor.md`, Block menu)
  slots: Slot[];
  params?: Param[]; // builtin and method parameters in order (argument counts below)
  aliases?: string[]; // Python spellings the parser accepts (`parser.md`), e.g. "random.randint"
  imports?: "random"; // a builtin's module (Builtin calls)
  precedence?(block: Expr): number; // `emitter.md`; undefined = atom
  requires?: "loop" | "function"; // where the statement may appear (E_BREAK_OUTSIDE, E_RETURN_OUTSIDE)
  hidden?: boolean; // not in the block menu (`draft`, `expr`)
  statement?: true; // an expression that the block menu also lists as a statement (Methods)
  createZero?(block: Expr): Expr; // a literal block's zero of the same type (`hoistAssign`)
  callee?(block: Expr): Callee; // a call-like block's callee and argument count
  create(): Stmt | Expr; // an expression slot it gives no value holds a draft with no text (`language.md`, Expressions, Drafts)
  menu?: MenuEntry[]; // a statement's entries of the block menu, when it has more than one (Statements)
  run?: StmtRunner | ExprRunner; // `interpreter.md`, Block definitions; a statement's: its box's effect, absent where its `flow` has no box that does one (Flow)

  python(block: Stmt | Expr, ctx: EmitContext): PyLine[] | string; // `emitter.md`: stmt → lines, expr → text
  notation(block: Stmt | Expr): string; // Notation
  lines?: string[]; // a statement's, or a method's that declares `statement`: the block editor's lines, each a notation (Editor lines)
  fieldsError?(fields: Readonly<Record<string, unknown>>): FieldFault | undefined; // `language.md`, Data
  text?(block: Stmt | Expr, slot: string): string; // Notation
  yields?(block: Expr, findKind: (e: Expr) => Kind | undefined): Kind | undefined; // Kinds
  items?: Kind; // a builtin's: the kind of each value that a loop takes from it (`language.md`, Kinds)
  iterate?: ExprIterator; // a builtin's: its values one at a time, where an `iterated` slot holds it (`interpreter.md`, Block definitions)
  names?(block: Stmt): [Name, ...Name[]]; // a loop's: the names the application gives its variable (Slots)
  locate?(block: Expr, ctx: RunContext, at: NodeId): Generator<Event, Ref, void>; // a target's place (`interpreter.md`, Block definitions)
  entries?: ValueEntry[]; // the entries of the value list (Value list entries)
  flow?:
    | { branch: { cond: string; yes: string; no: string } }
    | { loop: { cond: string; body: string } }
    | { each: { var: string; values: string; body: string } }
    | { jump: "exit" | "next" | "end" }; // Flow
};
export type MenuEntry = { name: string; create(): Stmt }; // label and help: block.<key>.<name>.label / .help
export type Param = { name: string; optional?: true }; // `name` as the notation writes it
export type FieldFault = { field: string; message: string }; // a stored field no edit writes
export type Callee = {
  name: Name;
  argc: number;
  family: "builtin" | "function" | "class" | "method"; // builtin, method: arity from `params`
};
export type Slot = // Slots
  | { name: string; role: "expr"; hint?: string; optional?: true; atom?: true; side?: "left" | "right"; iterated?: true; kind?: Kind; wrapped?: true } // hint: the word that a statement's slot shows while it holds no text (Slots); kind: the kind of a receiver (Slots); atom: its value binds as an atom (Notation); side: the side of its operator it stands on (Notation); iterated: a loop takes its values one at a time (`emitter.md`, Block definitions); wrapped: the statement shows the expression it holds as itself (Slots)
  | { name: string; role: "target"; hint?: string; binds?: true; stores?: string; names?: true } // binds: declares the variable its target is (`language.md`, Scope); stores: the slot whose value it stores; names: the application names its variable from the block definition's `names()` (Slots)
  | { name: string; role: "exprs"; hint?: string }
  | { name: string; role: "name" | "body" | "literal" | "operator" };
export type Kind = "number" | "text" | "truefalse" | "none" | "list" | "dict" | "object"; // `language.md`, Kinds
export type ValueEntry = {
  name: string; // "" for the block's own label and help, else block.<key>.<name>.label / .help
  group: "values" | "conditions" | "calculate" | "items" | "compare" | "convert"; // `editor.md`, Value list
  on?: Kind[]; // offered after a value of these kinds, which it takes as its first expression
  preset?: Record<string, unknown>; // slot values set on the block's create() (binop `op`)
  typed?: string; // its keys, which the explanation line shows and a typed word matches (`editor.md`, Explanation line; Value line, Words)
};
```

### Slots

A slot is one part of a block that the learner fills or edits. It has
one of seven roles:

- `expr` holds one expression.
- `exprs` holds an ordered list of expressions.
- `name` holds a name.
- `body` holds a region (`language.md`, Program).
- `target` holds one target (`language.md`, Statements). The emitter and
  the chart write it as the expression it is.
- `literal` holds the literal of an expression: `num.value` or
  `str.value`.
- `operator` holds the operator of an expression: `binop.op` or
  `unop.op`.

One role for a literal and an operator was rejected, because an
operator's value is a string too, so a text's literal could then be told
from an operator only by the block's type (The registry). For example:
`"Fizz"` and the `+` of `a + b` both hold a string.

No statement has a `literal` slot, because a statement's literal would be
a comment, and a caption takes the place of comments (`editor.md`,
Captions).

No statement has an `operator` slot, because the block editor edits an
operator only inside a value line's text (`editor.md`, Value line).

`optional` marks an `expr` slot that may hold no expression, such as the
value of `return` (`editor.md`, Block editor).

Every other `expr` slot, and every `target` slot, always holds an
expression.

Every `expr`, `target`, and `exprs` slot of a statement, and the `obj`
slot of a method that declares `statement` (Methods), declares `hint`,
the word written in place of the slot while it holds no text. No other
slot of an expression declares one (Notation, Drawing).

`kind` marks the `obj` slot of a method that declares `statement` with
the kind that the method is `on`, such as `list`, and its `hint` is the
same word. The slot is a receiver, whose value line offers the variables
that can take the method (`editor.md`, Value list, Receivers).

No statement has a `name` slot, because a statement names a variable in a
`target` slot, as Python's assignment and `for` do. A `name` slot of a
statement would be a second form of an empty slot, one with no node id.

A binding `target` slot names in `stores` the expression slot whose value
it stores. For example: `assign`'s `target` stores `value`. A loop's
binding slot has no `stores`, because each pass gives it one of the
loop's values, whose kind `language.md`, Kinds, states.

Each of `swap`'s two `target` slots names the other in `stores`, and
neither binds, because each target stores the value that the other held,
and a variable's kind comes from every value that the program puts into
it (`language.md`, Kinds).

A binding `target` slot that declares `names` holds a variable that the
application names from its block definition's `names()` (`language.md`,
Edits, Loop variables).

`each` names its variable from `i`, `j`, `k`, and the letters after `k`
when its values are a `range(...)` call, and from `x`, `y`, `z`, and
the letters before `x` otherwise. One list of names for every loop was rejected, because `i`
reads as a position, and a learner who takes a list's value for its
position writes `nums[i]` where `i` already holds the item.

`iterated` marks the `expr` slot whose values a loop takes one at a time:
`each`'s `values`.

`wrapped` marks the `expr` slot whose expression the statement shows as
itself, with that expression's lines, label, and help (Methods):
`expr`'s `expr`.

An `exprs` slot with no item is no empty slot. A list that must hold an
item was rejected, because a builtin's parameters already say how many
arguments it takes (Parameters), and `abs()` would fail twice.

### Parameters

A builtin or a method takes at least as many arguments as it has
parameters not marked `optional`, and at most as many as it has
parameters. `E_ARITY` gives as `expected`:

- the number of parameters not marked `optional`, when a call passes too
  few arguments
- the number of parameters, when a call passes too many

A builtin's or a method's `create()` gives it one empty argument per
parameter not marked `optional`, and a method's `create()` gives it an
empty `obj`.

An optional parameter is marked by `optional`, not in its name, because
wherever code looks a parameter up by the name that its notation writes,
it would have to strip a mark such as `n?`.

### The registry

`src/blocks/registry.ts` registers every block definition, and it is the
only registry. Every other module reaches a block definition through it.

No module other than a block definition's file and the registry's
`registryKey` branches on a block's `type`, a builtin name, or a method
name. Traversal, validation, the block menu, the value list, and the chart
read a block definition's `slots`, `entries`, and flags instead.

## Catalog keys

Each block definition has these keys in `en.json`, and `ja.json`
provides the same keys:

- `block.<key>.label`: the block definition's name in the block menu and
  the value list
- `block.<key>.help`: its help
- `block.<key>.slot.<slot>`: the name of each slot of a statement, and
  of each slot and parameter of a method that declares `statement`, that
  the editor shows as a field, which labels the field for assistive
  technology (`editor.md`, Block editor). For example,
  `block.assign.slot.target` is `variable`, and `block.assign.slot.value`
  is `value`.
- `block.<key>.<name>.label` and `block.<key>.<name>.help`: the label and
  the help of a value list entry with a `name`, or of an entry of the
  block definition's `menu`

The hidden `draft` block definition has its label and help.

The explanation line writes an entry's keys from `typed` (`editor.md`,
Explanation line). No help names its entry's keys, because a help that
named them would repeat the entry's `typed` in every locale.

A block's notation isn't a catalog key. It is the block definition's
`notation()`, the same in every locale (Notation).

## Statements

The statement block definitions. The hints column gives the `hint` of
each `expr`, `target`, and `exprs` slot, in the order of the slots
(Notation, Drawing). The Python column is the exact emitted text, and
`<x>` stands for an emitted slot.

| key        | category   | slots                  | hints                       | notation                                       | Python                                                                                   |
| ---------- | ---------- | ---------------------- | --------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `assign`   | variables  | target, value          | `variable`, `value`         | `{target} ← {value}`                           | `<target> = <value>`                                                                     |
| `if`       | conditions | cond, then, else       | `condition`                 | `{cond}` (its diamond, `chart.md`, Shapes)     | `if <cond>:` … `elif <cond>:` / `else:` (else omitted when empty; empty region → `pass`) |
| `each`     | loops      | var, values, body      | `variable`, `values`        | `for {var} in {values}`                        | `for <var> in <values>:`                                                                 |
| `while`    | loops      | cond, body             | `condition`                 | `{cond}` (its diamond)                         | `while <cond>:`                                                                          |
| `break`    | loops      |                        |                             | `break`                                        | `break`                                                                                  |
| `continue` | loops      |                        |                             | `continue`                                     | `continue`                                                                               |
| `print`    | output     | args                   | `values`                    | `print({args})`                                | `print(<a>, <b>)`                                                                        |
| `return`   | functions  | value?                 | `value`                     | `return {value}`, drawn `return` with no value | `return <value>` / `return`                                                              |
| `expr`     |            | expr                   | `call`                      | `{expr}`                                       | `<expr>`                                                                                 |
| `swap`     | variables  | a, b                   | `first`, `second`           | `{a} ↔ {b}`                                    | `<a>, <b> = <b>, <a>`                                                                    |

`if` writes its `else` region as `elif` where `emitter.md`, Block
definitions, says, and as `else:` otherwise.

`swap` is in `variables` beside `assign`, rather than in `lists`,
because it exchanges the values of two places, variables as well as
items, as an assignment stores a value into one.

`expr` has no category, because the block menu lists it only as the
method statements and the calls that it wraps (Methods).

The block menu labels each statement by what it does:

| key        | label                                |
| ---------- | ------------------------------------ |
| `assign`   | Store a value in a variable          |
| `swap`     | Swap two values                      |
| `print`    | Print values to Output               |
| `if`       | Split into Yes and No by a condition |
| `each`     | Repeat for each value                |
| `while`    | Repeat while a condition is true     |
| `break`    | Leave the loop                       |
| `continue` | Skip to the next pass                |
| `return`   | Return a value from the function     |

A label says what the step does, in the words that the problems, the
chart, and the narration use, because the menu's row already writes the
step's keyword beside it (`editor.md`, Block menu). A label that names
the keyword, such as `If` or `Break`, was rejected, because it repeats
the row's form and tells a learner nothing the form doesn't. `Assign`
was rejected, because no text that a learner reads says assign, while
the problems say store.

A statement's help uses the words of its label and of the chart: the
help of `assign` says that it stores a value, the help of `if` names the
`Yes` side and the `No` side, as the chart labels a diamond's exits
(`chart.md`, Shapes), and the help of `continue` names the next pass, as
the narration counts passes (`run.md`, Narration).

`each` is the loop over values, as Python's `for`. Its `menu` offers it
as two entries:

| name    | label                             | creates                   |
| ------- | --------------------------------- | ------------------------- |
| `count` | Repeat for each number in a range | `for i in range()`        |
| `list`  | Repeat for each item of a list    | `for x in values`, its values an empty slot |

`create()` gives the block of `count`. The values of `count` are a
`range` call with no argument, as a choice of `range` in the value list
writes it (`editor.md`, Value list, Choosing), because a call inside a
field's value holds no draft (`language.md`, Expressions, Drafts).

Two loop block definitions, one that counts and one over a list, were
rejected, because Python has one `for`, and a counting loop of its own,
as JavaScript's `for`, would be emitted as a `while`. One menu entry was
rejected, because a learner who wants to count from 1 to `n` wouldn't
think to write `range` into a loop over values.

An assignment is made from its target and its value by
`createAssignment()` in `assign.ts`, whether an edit, a copy of a
program, or the `create()` of `assign` makes it.

## Expressions

The expression block definitions:

| key         | slots           | notation                                                            | Python                 |
| ----------- | --------------- | ------------------------------------------------------------------- | ---------------------- |
| `num`       | value           | `{value}`                                                           | `raw`                  |
| `str`       | value           | `"{value}"`                                                         | double-quoted, escaped |
| `bool`      |                 | `True` / `False`                                                    | `True` / `False`       |
| `none`      |                 | `None`                                                              | `None`                 |
| `var`       | name            | `{name}`                                                            | `name`                 |
| `binop`     | op, left, right | `{left} {op} {right}` (Notation)                                    | infix (`emitter.md`)   |
| `unop`      | op, operand     | `-{operand}` / `not {operand}`                                      | `-<x>` / `not <x>`     |
| `index`     | list, index     | `{list}[{index}]`                                                   | `<list>[<index>]`      |
| `list`      | items           | `[{items}]`                                                         | `[<a>, <b>]`           |
| `key`       | dict, key       | `{dict}[{key}]`                                                     | `<dict>[<key>]`        |
| `dict`      | entries         | `{ {entries} }`                                                     | `{<k>: <v>, …}`        |
| `attribute` | obj, attr       | `{obj}.{attr}`                                                      | `<obj>.<attr>`         |
| `new`       | cls, args       | `{cls}({args})`                                                     | `<Cls>(<args>)`        |
| `call`      | fn, args        | `{fn}({args})`                                                      | `<fn>(<args>)`         |

A variable is made from its name by `createVariable()` in `var.ts`,
whether the parser, an edit, or a copy of a program makes it. Writing the
variable in each of those places was rejected, because a check of a
variable's name would then have to be made in each place.

`createVariable()` refuses only `""`, the name that `migrate()` rejects
(`language.md`, Data, Faults that `migrate()` rejects). `validate()`
reports any other name that a statement declares and that breaks
`language.md`, Identifiers, as `E_BAD_NAME`. Refusing such a name in
`createVariable()` was rejected, because `hoistAssign` makes a variable
of a name that the program already assigns, such as `myTotal`, and the
fix would then fail.

The `create()` of `var` gives a variable whose name holds `""`, and
nothing calls it. It stays because every block definition declares
`create()` (The block definition). Making `create()` optional was
rejected, because the block menu and the value list would then have to
show that each block definition they make declares one.

## Builtin calls (`key = "call:<name>"`)

The builtins, each an expression:

| name                         | args | notation                                           | Python                                 |
| ---------------------------- | ---- | -------------------------------------------------- | -------------------------------------- |
| `len`                        | a    | `len({a})`                                         | `len(<a>)`                             |
| `abs`                        | x    | `abs({x})`                                         | `abs(<x>)`                             |
| `min`, `max`                 | a, b | `min({a}, {b})` / `max({a}, {b})`                  | `min(<a>, <b>)` / `max(<a>, <b>)`      |
| `sum`                        | a    | `sum({a})`                                         | `sum(<a>)`                             |
| `str`, `int`, `float`        | x    | `str({x})` / `int({x})` / `float({x})`             | `str(<x>)` / `int(<x>)` / `float(<x>)` |
| `randint`                    | a, b | `random.randint({a}, {b})`                         | `random.randint(<a>, <b>)`             |
| `range`                      | a, b?, c? | `range({a})` / `range({a}, {b})` / `range({a}, {b}, {c})` | `range(<args>)` in an `iterated` slot, else `list(range(<args>))` |

A builtin is named as Python names it. A name of its own, such as
`absolute` for `abs`, was rejected, because the chart writes the Python
name. A function could then take the Python name and be drawn as the
builtin. The name that the function couldn't take would be one the
learner never reads.

`range` takes its arguments as Python's `range` does: `range(stop)`,
`range(start, stop)`, and `range(start, stop, step)` (`language.md`,
Semantics, Ranges). Its parameters are named `a`, `b`, and `c`, because
the first argument is the stop when it is the only one and the start
otherwise, so no one name fits it. A loop takes its values one at a
time, so the emitter writes `range` there as Python's own, and anywhere
else as the list that the run holds (`emitter.md`, Block definitions).

Python calls a builtin of a module, such as `randint` of `random`, as
`<module>.<name>`. The parser accepts that spelling as the builtin's
alias, and the emitter adds `import <module>` (`emitter.md`).

## Methods (`key = "method:<name>"`)

The methods:

| name     | on   | category | used as    | args            | notation                                      | Python                                         |
| -------- | ---- | -------- | ---------- | --------------- | --------------------------------------------- | ---------------------------------------------- |
| `append` | list | `lists`  | stmt       | value           | `{obj}.append({value})`                       | `<obj>.append(<value>)`                        |
| `insert` | list | `lists`  | stmt       | position, value | `{obj}.insert({position}, {value})`           | `<obj>.insert(<position>, <value>)`            |
| `pop`    | list | `lists`  | stmt, expr | position?       | `{obj}.pop()` / `{obj}.pop({position})`       | `<obj>.pop()` / `<obj>.pop(<position>)`        |
| `copy`   | list |          | expr       |                 | `{obj}.copy()`                                | `<obj>.copy()`                                 |
| `sort`   | list | `lists`  | stmt       |                 | `{obj}.sort()`                                | `<obj>.sort()`                                 |
| `get`    | dict |          | expr       | k, default      | `{obj}.get({k}, {default})`                   | `<obj>.get(<k>, <default>)`                    |
| `keys`   | dict |          | expr       |                 | `{obj}.keys()`                                | `list(<obj>.keys())`                           |

Every method block definition has `shape: "expr"`, and its receiver is
the `method` expression's `obj` slot, which binds as an atom (Notation,
The form of an expression), as `index`'s `list` does.

A method used as `stmt` (`append`, `insert`, `pop`, `sort`) declares
`statement: true` and a category. The block menu lists such a block
definition among the statements of its category, and its entry inserts
an `expr` statement
that wraps the block that `create()` gives, as an entry of a program's
function inserts an `expr` statement that wraps the call (`editor.md`,
Block menu). Giving a method statement `shape: "stmt"` was rejected,
because every reader of `shape`, such as the chart's notation and
`migrate()`, would then take the method expression for a statement.

The block menu labels the method statements by what each does to the
list:

| name     | label                     |
| -------- | ------------------------- |
| `append` | Add an item at the end    |
| `insert` | Add an item at a position |
| `pop`    | Remove an item            |
| `sort`   | Sort a list               |

The two ways to add share the verb `Add` and differ by where the item
goes, because a learner chooses a step by what it does to the list.
Naming one `Insert`, after its method, was rejected, because the row
already writes the method before the label (`editor.md`, Block menu).

`pop` is also an expression, which the value list offers after a list as
its entry `take` (Value list entries), because taking out an item to use
it gives a value. One block definition serves both, because they are
one method of Python.

The `expr` block definition itself is `hidden`, so the block menu offers
it only as those method statements and as calls. Its `expr` slot
declares `wrapped` (Slots).

A statement shows the lines of the block definition of the expression in
its `wrapped` slot when that block definition declares `lines` (Editor
lines) and the expression passes a number of arguments that its
parameters take (Parameters), and its own line otherwise. The number
must fit, because each field of a method's line edits the argument at
its parameter's place, so with any other number an argument would have
no field, or a parameter that isn't optional would have no argument. For
example: a call of a function reads `greet(name)`, an `insert` reads
`list.insert(position, value)`, and `nums.insert(5)` typed into a call's
line keeps that line.

While a `wrapped` slot holds a call, an expression whose block
definition declares `callee`, the statement shows the label and the help
of that block definition, in the block editor and in the names of its
fields (`editor.md`, Block editor), because the label of the hidden
`expr` block definition names no block that a learner chose. While the
slot holds anything else, such as a draft, the statement shows its own
label and help. For example: an `append` is named
`Add an item at the end`, and an `expr` statement whose call was
cleared is named `Call`.

## Classes

The learner edits a class in its attribute table, which lists its
attributes in order, and adds, removes, and reorders attributes there.
Each attribute has a name and a default that `language.md`, Semantics,
Objects, allows.

The emitted form:

```python
class Value:
    def __init__(self, data=0.0, grad=0.0, prev=None, op=""):
        self.data = data
        self.grad = grad
        self.prev = [] if prev is None else prev
        self.op = op

    def __repr__(self):
        return f"Value(data={self.data!r}, grad={self.grad!r}, prev={self.prev!r}, op={self.op!r})"
```

A `[]` or `{}` default uses the `None` idiom, and any other default is a
literal. `__repr__` lists the attributes in order, as `print` does
(`language.md`, Semantics, Calls).

## Notation

The chart, the block menu, the explanation line, and the narration all
write a block from its block definition's `notation(block)`: the
notation column of the block definition tables, with `{slot}`
placeholders.

A notation is the same in every locale, because the learner reads a block
again at every step of a run, in whatever language they read.

The words a
learner needs to choose and understand a block definition come in the
learner's language, unlike a notation (`pages.md`, Catalogs): the label,
the help, the value list, the explanation line, and the narration.

### Literals and operators

`text(block, slot)` writes a `literal` or an `operator` slot, and
defaults to the slot's string value.

`num` writes `raw`.

`binop`'s `op` writes each operator as Python writes it (Symbols).

The notation of the hidden `draft` block is its text (`language.md`,
Expressions, Drafts).

### The form of an expression

Every expression is one of these:

- an operator between or before its values: `i % 15`, `not done`
- a call: `len(nums)`, `f(x)`
- an item, a key, or an attribute: `nums[i]`, `d["a"]`, `node.next`
- a value

No expression is written in the learner's language, so no rule of the
chart or the editor reads a translated word. The words of a notation are
Python's, the same in every locale: `and`, `not`, `len`, `print`.

The chart and the value line parenthesize operators as the emitter does
(`emitter.md`).

The value of a slot that declares `atom` binds as an atom, as Python
binds the value that it takes an item from, so an operation in that slot
is parenthesized. For example: the list of an item, as in `(a + b)[0]`.

The emitter, the chart, and the value line read that one `atom`
declaration.

Each `expr` slot of a block definition with a precedence declares `side`,
the side of its operator it stands on. Taking the first slot as the left
side was rejected, because a prefix operator's only slot stands on its
right. For example: `not`'s `operand` is on the right, so `not (not x)`
keeps its parentheses.

The emitter, the chart, and the value line read that one `side`
declaration to parenthesize as `emitter.md`, Parentheses, says.

A block definition declares its `expr`, `exprs`, and `target` slots in
the order its notation shows them, so the slot that the editor takes as
an expression's first (`editor.md`, Value list, Choosing) is the one the
learner reads first. A function that reads those slots in the notation's
order was rejected, because the first slot would then follow a second
rule beside the declared order, and each reader of the first slot would
have to choose between them.

### Symbols

Comparison and arithmetic are written with Python's symbols, such as
`==`, `!=`, `<=`, `*`, and `/`. These were rejected:

- the symbols of school, such as `=`, `≠`, `≤`, `×`, and `÷`, because
  the learner would read one symbol and type another
- an operation written in words, such as
  `(remainder of i divided by 15) == 0`, because it needs parentheses
  of its own, carries one language's word order into every
  translation, and is a second notation that the learner gives up for
  Python

A variable gets a value with `←`, the first time and every time after,
because no adult reads the arrow as an equation, as a learner reads
Python's `=`. For example: `total ← 0`. A first assignment has no
form of its own, because Python has none, and a separate `create` form
would draw one statement two ways.

A swap joins the two places it exchanges with `↔`, as an assignment
gives a variable its value with `←`. These were rejected:

- a call, such as `swap(nums[j], nums[j + 1])`, because Python has no
  `swap` function, so the learner would look in Python for a call that
  isn't there
- Python's exchange, such as
  `nums[j], nums[j + 1] ← nums[j + 1], nums[j]`, because it writes each
  place twice, and the learner would have to check that both sides name
  the same two places

For example: `nums[j] ↔ nums[j + 1]`.

### Calls and statements

A builtin and a method are written as calls, named as Python names them.

A builtin of a module is written with its module, as Python calls it.
Writing it without its module, as `randint`, was rejected, because a
value line and the `Python` tab write the module. The learner would then
read one call in two forms. For example: `random.randint`.

`print`, `return`, `break`, and `continue` are written as Python writes
them.

The `Python` tab writes Python (`emitter.md`), where `←` becomes `=`.

### Drawing

The items of an `exprs` slot, a call's arguments, and a function's
parameters are separated by `, `, as Python separates them, in every
locale.

On the chart and in the editor, a variable is written as a bold word in
the variable color, never in a box, because a box would cut the block into
pieces.

A slot still to fill is written as its hint rather than as `…`, because
a hint says what goes there, while `…` says only that something is
missing.

A hint is gray and never bold, so it never reads as a variable.

A slot's hint is:

- for a slot of a statement, or the `obj` slot of a method that
  declares `statement`: its `hint` (Statements; Methods)
- for an argument of a call of the program's or a module's function, or
  of a method that declares `statement`: the parameter's name
- for any other slot of an expression: `value`

For example: an assignment whose value is an empty slot is drawn
`total ← value`, an `insert` just inserted is drawn
`list.insert(position, value)`, and the explanation line writes
`dp[value]`, not `dp[position]`.

An expression's slot is written as `value` rather than as a name of its
own, because the operation's name stands beside it wherever it is
written and says what the value is for. For example: the explanation
line writes `Item at a position` beside `dp[value]` (`editor.md`,
Explanation line).

A hint is a word of the notation, so it is the same in every locale
(Notation). A hint in the learner's language was rejected, because a
chart node would then hold that language beside the notation, in two
typefaces (`pages.md`, Typefaces).

A block is drawn as its notation writes it, with no capital letter
added.

## Flow

A block definition's `flow` states its part of the flow graph
(`language.md`, Flow graph): its chart nodes, the edges between them,
and the regions it holds. The chart draws that part (`chart.md`,
Shapes), and the runner walks it (`interpreter.md`, Runner). A statement
block definition without `flow` is one box, whose visit runs its `run`.

- `if` declares `{ branch: { cond: "cond", yes: "then", no: "else" } }`:
  a diamond that evaluates `cond`, the regions `then` and `else`, and
  their merge.
- `while` declares `{ loop: { cond: "cond", body: "body" } }`: a diamond
  that evaluates `cond` at each check, the region `body`, and an edge
  back to the diamond.
- `each` declares `{ each: { var: "var", values: "values", body: "body" } }`:
  a check that takes the next of the values of `values`, a take that
  stores that value at the target of `var`, the region `body`, and an
  edge back to the check.
- `break` declares `{ jump: "exit" }`, `continue` declares
  `{ jump: "next" }`, and `return` declares `{ jump: "end" }`. Each is a
  box whose edge leads where control goes: out of the innermost loop
  around it, into that loop's next pass, or to `End`.

`if`, `while`, `each`, `break`, and `continue` declare no `run`, and
the runner, not the block, chooses the next chart node from the edges. `return`'s `run`
evaluates its value and gives it as its routine's value. A `run` that
controls its own passes beside a declaration of the chart was rejected,
because the two would describe one block's control flow twice, and the
chart could draw a chart node that the run never visits.

A block definition whose `flow` is `loop` or `each` is a loop: its
`body` is a loop body (`requires`; `E_BREAK_OUTSIDE`).

The check and the take of `each` write these texts, as notation with
`{slot}` placeholders, the same in every locale (`chart.md`, Shapes,
Loops):

| check               | take             |
| ------------------- | ---------------- |
| `next in {values}`  | `{var} ← next`   |

`next` names the value that the check takes, as Python's `next()` takes
the next value of what a `for` loops over.

The chart draws the check as it draws every diamond's condition
(`chart.md`, Shapes, Diamonds). For example: `next in range(1, n + 1)`.

## Editor lines

A statement block definition, and a method that declares `statement`,
declares `lines`, the lines of the block editor below its caption line
(`editor.md`, Block editor). Each line is a notation with a placeholder
for each slot, or for each parameter of a method, that writes the step as
Python writes it, its keyword included.

| key             | notation                            |
| --------------- | ----------------------------------- |
| `assign`        | `{target} ← {value}`                |
| `if`            | `if {cond}`                         |
| `each`          | `for {var} in {values}`             |
| `while`         | `while {cond}`                      |
| `print`         | `print({args})`                     |
| `return`        | `return {value}`                    |
| `expr`          | `{expr}`                            |
| `swap`          | `{a} ↔ {b}`                         |
| `method:append` | `{obj}.append({value})`             |
| `method:insert` | `{obj}.insert({position}, {value})` |
| `method:pop`    | `{obj}.pop({position})`             |
| `method:sort`   | `{obj}.sort()`                      |

`break` and `continue` declare no line, because they have no slot to
fill.

A line has no label, so it reads as the block menu's row that inserted
the block, each hint now a field (`editor.md`, Block menu). A label
before each line, such as `Assign` or `Condition`, was rejected, because
the line's keyword or its first field already says which step it is, and
the label repeated the menu's row in a column 4 rem wide.

`each`'s line writes its variable as the text that the application
gave it, and its values in a value line (`editor.md`, Block editor).

Reading the lines from the block's notation was rejected, because the
notation of `if` and `while` is their condition alone, as their diamonds
draw it (Statements), while their lines start with their keywords.

A method's line writes its receiver and each parameter as fields, and
the method's name and its brackets as text between them, as an
assignment's line writes `←` between its fields. So the learner fills
only the parts and can't type over the method's name. One field for the
whole call, which held `.append()` with the caret before it, was
rejected, because the learner then typed the list before a dot and moved
into the brackets by hand.

## Value list entries

Expression block definitions declare the entries of the value list
(`editor.md`, Value list) in `entries`. The value list offers an entry with
`on` after a value of those kinds, and the entry takes that value as the
first expression it holds. The value list offers an entry without `on`
where a value is expected. Kinds are those of `language.md`, Kinds, and
`any` in the `on` column means every kind. Each block definition declares
its own entries, because one block definition serves several groups:
`binop` is `Add`, `Equals`, and `And`.

| key               | name       | label                   | group      | on                   | typed |
| ----------------- | ---------- | ----------------------- | ---------- | -------------------- | ----- |
| `str`             |            | Text                    | values     |                      |       |
| `bool`            | `true`     | True                    | values     |                      |       |
| `bool`            | `false`    | False                   | values     |                      |       |
| `none`            |            | None                    | values     |                      |       |
| `list`            | `empty`    | Empty list              | values     |                      | `[]`  |
| `dict`            |            | Empty dict              | values     |                      |       |
| `unop`            | `not`      | Not                     | conditions |                      | `not` |
| `binop`           | `and`      | And                     | conditions | truefalse            | `and` |
| `binop`           | `or`       | Or                      | conditions | truefalse            | `or`  |
| `call:randint`    |            | Random whole number     | calculate  |                      | `randint` |
| `call:range`      |            | Whole numbers in a range | calculate |                      | `range` |
| `binop`           | `add`      | Add                     | calculate  | number, text         | `+`   |
| `binop`           | `sub`      | Subtract                | calculate  | number               | `-`   |
| `binop`           | `mul`      | Multiply                | calculate  | number               | `*`   |
| `binop`           | `div`      | Divide                  | calculate  | number               | `/`   |
| `binop`           | `mod`      | Remainder               | calculate  | number               | `%`   |
| `binop`           | `floorDiv` | Whole-number quotient   | calculate  | number               | `//`  |
| `binop`           | `pow`      | Power                   | calculate  | number               | `**`  |
| `call:abs`        |            | Absolute value          | calculate  | number               | `abs` |
| `call:max`        |            | Larger of two           | calculate  | number, text         | `max` |
| `call:min`        |            | Smaller of two          | calculate  | number, text         | `min` |
| `index`           |            | Item at a position      | items      | list                 | `[`   |
| `method:pop`      | `take`     | Take the last item      | items      | list                 |       |
| `call:len`        |            | Number of items         | items      | list, text, dict     | `len` |
| `call:sum`        |            | Sum                     | items      | list                 | `sum` |
| `method:copy`     |            | Copy of the list        | items      | list                 |       |
| `binop`           | `join`     | Join with another list  | items      | list                 |       |
| `key`             |            | Value at a key          | items      | dict                 |       |
| `attribute`       |            | Value of an attribute   | items      | object               |       |
| `binop`           | `eq`       | Equals                  | compare    | any                  | `==`  |
| `binop`           | `ne`       | Does not equal          | compare    | any                  | `!=`  |
| `binop`           | `lt`       | Less than               | compare    | number, text         | `<`   |
| `binop`           | `le`       | At most                 | compare    | number, text         | `<=`  |
| `binop`           | `gt`       | Greater than            | compare    | number, text         | `>`   |
| `binop`           | `ge`       | At least                | compare    | number, text         | `>=`  |
| `binop`           | `in`       | Is in                   | compare    | any                  | `in`  |
| `call:str`        |            | As text                 | convert    | any                  | `str` |
| `call:int`        |            | As whole number         | convert    | number, text         | `int` |
| `call:float`      |            | As decimal              | convert    | number, text         | `float` |

An entry's label says what the entry does or gives, in words that a
learner who has never programmed reads. A label that repeats the entry's
form, such as `len`, was rejected, because the row already writes the
form beside the label (`editor.md`, Value list). For example: `Add`,
`Number of items`.

`in`'s label names no kind, because its right side may be a list, a
dict, or a text, and no other label of `compare` names a kind. `Is in a
list` was rejected, because the entry tests a dict and a text as well.

`method:pop`'s entry has a name of its own, `take`, because the block
definition's own label names the statement that the block menu inserts
(Methods).

`binop` entries preset `op`, and `bool` entries preset `value`. `list`'s
`empty` presets no item, so a list with items is named by the block
definition's own label, `List`.

No two entries name the same keys, so typed keys name one entry at
most.

The help of `and` says that it is true when both sides are. The help of
`or` says that it is true when one side or both are, because in everyday
English "or" often means only one.

## Kinds

The expression block definitions give these kinds (`language.md`, Kinds):

| key | kind |
| --- | --- |
| `num` | a number |
| `str` | a text |
| `bool` | a true/false value |
| `none` | none |
| `unop` | a true/false value for `not`, and a number for `-` |
| `binop`, a comparison or `in` | a true/false value |
| `binop`, `and` or `or` | the kind of both values when they agree |
| `binop`, `+` | the kind of both values when they agree and aren't true/false |
| `binop`, `*` | a list or a text when one value is a list or a text |
| `binop`, any other case | a number |
| `call:abs`, `call:int`, `call:float`, `call:randint` | a number |
| `call:str` | a text |
| `call:min`, `call:max` | the kind of their first argument |
| `call:len`, `call:sum` | a number |
| `list`, `method:copy`, `call:range` | a list |
| `dict` | a dict |
| `new` | an object |

Where the table gives no kind, the expression has none, because a wrong
kind would hide the entries that apply, while no kind lists every entry.

`index`, `key`, `attribute`, and `method:pop` have no kind, because the
kind of an item would need a list kind that names the kind of its items,
and a kind doesn't hold that (`language.md`, Kinds). A loop's variable
over a list has no kind for the same reason.

`call:range` declares `items: "number"`, because every value of a range
is a whole number.

## Verification

Each block definition has these tests:

- one that asserts its exact notation, its exact Python text, and a
  statement's hints, as the block definition tables give them
- one that asserts its event sequence and result
- one per rule filed under it (`language.md`, Semantics)
- where it can fail, one error case
