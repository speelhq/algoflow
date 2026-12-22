# Blocks

A block definition describes one kind of statement or expression of the
block language. Every other part of the application reads its
declarations. This file states what a block definition declares, and lists
every block definition.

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
  | { name: string; role: "expr"; hint?: string; optional?: true; atom?: true; side?: "left" | "right"; iterated?: true; kind?: Kind; wrapped?: true } // hint, optional, iterated, kind, wrapped: Slots; atom, side: Notation, The form of an expression
  | { name: string; role: "target"; hint?: string; binds?: true; stores?: string; names?: true } // binds, stores, names: Slots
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

A slot is one part of a block that the learner fills or edits. Its role
says what it contains:

- `expr`: one expression
- `exprs`: an ordered list of expressions
- `name`: a name
- `body`: a region (`language.md`, Program)
- `target`: one target (`language.md`, Statements). The chart writes it as
  any other expression.
- `literal`: the literal of an expression, `num.value` or `str.value`
- `operator`: the operator of an expression, `binop.op` or `unop.op`

One role for a literal and an operator was rejected, because an operator's
value is a string too. Only the block's type could then tell a text's
literal from an operator (The registry). For example: `"Fizz"` and the `+`
of `a + b` are both strings.

No slot of a statement has one of these roles:

- `literal`: a statement's literal would be a comment, and captions
  replace comments (`editor.md`, Captions).
- `operator`: the block editor edits an operator only inside a value
  line's text (`editor.md`, Value line).
- `name`: a statement names a variable in a `target` slot, as Python's
  assignment and `for` do. An empty `name` slot would be an empty slot
  without a node id.

`optional` marks an `expr` slot that may be left without an expression,
such as the value of `return` (`editor.md`, Block editor). Every other
`expr` slot, and every `target` slot, always has an expression.

`hint` is the word shown in place of a slot without text (Notation,
Drawing). These slots declare one, and no other slot does:

- every `expr`, `target`, and `exprs` slot of a statement
- the `obj` slot of a method that declares `statement` (Methods)

`kind` marks the `obj` slot of a method that declares `statement`. It is
the kind that the method is `on`, such as `list`, and the slot's `hint` is
the same word. The slot is a receiver, and its value line offers the
variables that can take the method (`editor.md`, Value list, Receivers).

`binds` marks a `target` slot that declares a variable (`language.md`,
Scope, Visibility).

`stores` names the slot whose value a `target` slot stores
(`language.md`, Kinds):

- `assign`'s `target` stores `value`.
- Each of `swap`'s two `target` slots stores the value of the other.
- A loop's `target` slot has no `stores`, because each pass gives it one
  of the loop's values.

`names` marks a `target` slot whose variable the application names
(`language.md`, Edits, Loop variables). The names come from the block
definition's `names()`. `each` gives these names:

- when its values are a `range(...)` call: `i`, `j`, `k`, and then the
  letters after `k`
- otherwise: `x`, `y`, `z`, and then the letters before `x`, from `w` back
  to `a`

One list of names for every loop was rejected, because `i` reads as a
position. A learner who takes a list's value for its position writes
`nums[i]`, although `i` is already the item.

`iterated` marks the `expr` slot whose values a loop takes one at a time:
`each`'s `values`.

`wrapped` marks the `expr` slot whose expression the statement shows as
itself (Methods): `expr`'s `expr`.

An `exprs` slot with no item isn't an empty slot. Requiring an item was
rejected, because a builtin's parameters already say how many arguments it
takes (Parameters). `abs()` would then have two errors.

### Parameters

The parameters of a builtin or a method say how many arguments it takes:

- at least the number of parameters not marked `optional`
- at most the number of parameters

When a call passes too few or too many, the `expected` of `E_ARITY` is the
limit that the call breaks.

The `create()` of a builtin or a method makes one empty argument for each
parameter not marked `optional`. A method's `create()` also makes an empty
`obj`.

`optional` marks an optional parameter. Its name has no mark, such as the
`?` of `n?`. Code looks a parameter up by the name that its notation
writes, and would have to strip the mark each time.

### The registry

`src/blocks/registry.ts` is the only registry, and it registers every
block definition. Every other module reaches a block definition through
it.

No module other than a block definition's file and the registry's
`registryKey` branches on a block's `type`, a builtin name, or a method
name. Traversal, validation, the block menu, the value list, and the chart
read the block definition's `slots`, `entries`, and flags instead.

## Catalog keys

Each block definition has these keys in `en.json`:

- `block.<key>.label`: the block definition's name in the block menu and
  the value list
- `block.<key>.help`: its help
- `block.<key>.slot.<slot>`: the name of a field in the block editor's
  lines, for assistive technology (`editor.md`, Block editor). Such a
  field edits a slot of a statement, or a slot or parameter of a method
  that declares `statement`. For example, `block.assign.slot.target` is
  `variable`, and `block.assign.slot.value` is `value`.
- `block.<key>.<name>.label` and `block.<key>.<name>.help`: the label and
  the help of a value list entry with a `name`, or of an entry of the
  block definition's `menu`

The `draft` block definition has a label and a help, although neither the
block menu nor the value list offers it.

No help names its entry's keys. The explanation line writes them from
`typed` (`editor.md`, Explanation line), and a help would repeat them in
every locale.

A block's notation isn't a catalog key, because it is the same in every
locale (Notation).

## Statements

This section lists the statement block definitions. The hints column gives
the `hint` of each `expr`, `target`, and `exprs` slot, in the order of the
slots (Notation, Drawing). The Python column gives the exact emitted text.
In it, `<x>` is the emitted text of a slot, or of one item of a slot.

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

`emitter.md`, Block definitions, says when `if` writes its `else` region
as `elif`.

`swap` is in `variables` beside `assign`, not in `lists`, because it
exchanges the values of variables as well as of items.

`expr` has no category, because the block menu lists it only as the method
statements and the calls that it wraps (Methods).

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

A label says what the step does, in the words of the problems, the chart,
and the narration. The menu's row already writes the step's keyword beside
it (`editor.md`, Block menu). These labels were rejected:

- one that names the keyword, such as `If` or `Break`, because it repeats
  the row's form and tells the learner nothing more
- `Assign`, because no text that a learner reads says assign, and the
  problems say store

A statement's help uses the words of its label and of the chart:

- The help of `assign` says that it stores a value.
- The help of `if` names the `Yes` side and the `No` side, as the chart
  labels a diamond's exits (`chart.md`, Shapes).
- The help of `continue` names the next pass, as the narration counts
  passes (`run.md`, Narration).

`each` is the loop over values, as Python's `for` is. Its `menu` gives the
block menu two entries:

| name    | label                             | creates                   |
| ------- | --------------------------------- | ------------------------- |
| `count` | Repeat for each number in a range | `for i in range()`        |
| `list`  | Repeat for each item of a list    | `for x in values`, where `values` is an empty slot |

`create()` makes the block of `count`. Its `range` call has no argument,
as the value list writes a choice of `range` (`editor.md`, Value list,
Choosing). An empty argument would be a draft, and a call inside a field's
value contains none (`language.md`, Expressions, Drafts).

These were rejected:

- Two loop block definitions, one that counts and one over a list, because
  Python has one `for`. A counting loop of its own, as JavaScript's `for`
  is, would be emitted as a `while`.
- One menu entry, because a learner who wants to count from 1 to `n`
  wouldn't think of writing `range` in a loop over values.

`createAssignment()` in `assign.ts` makes every assignment from its target
and its value. Edits, copies of a program, and the `create()` of `assign`
all use it.

## Expressions

This section lists the expression block definitions. Builtins and methods
have sections of their own, and `draft` has no notation of its own
(`language.md`, Expressions, Drafts).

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

`createVariable()` in `var.ts` makes every variable from its name. The
parser, edits, and copies of a program all use it. Writing the variable in
each of those places was rejected, because each place would then need its
own check of the name.

`createVariable()` refuses only `""`, the name that `migrate()` rejects
(`language.md`, Data, Faults that `migrate()` rejects). When a statement
declares another name that breaks `language.md`, Identifiers, `validate()`
reports `E_BAD_NAME`. Refusing such a name in `createVariable()` was
rejected. `hoistAssign` makes a variable of a name that the program
already assigns, such as `myTotal`, and the fix would then fail.

The `create()` of `var` makes a variable with the name `""`, and nothing
calls it. It exists because every block definition declares `create()`
(The block definition). An optional `create()` was rejected, because the
block menu and the value list would then have to check that it is there.

## Builtin calls (`key = "call:<name>"`)

A builtin is an expression that calls one of these functions of Python:

| name                         | args | notation                                           | Python                                 |
| ---------------------------- | ---- | -------------------------------------------------- | -------------------------------------- |
| `len`                        | a    | `len({a})`                                         | `len(<a>)`                             |
| `abs`                        | x    | `abs({x})`                                         | `abs(<x>)`                             |
| `min`, `max`                 | a, b | `min({a}, {b})` / `max({a}, {b})`                  | `min(<a>, <b>)` / `max(<a>, <b>)`      |
| `sum`                        | a    | `sum({a})`                                         | `sum(<a>)`                             |
| `str`, `int`, `float`        | x    | `str({x})` / `int({x})` / `float({x})`             | `str(<x>)` / `int(<x>)` / `float(<x>)` |
| `randint`                    | a, b | `random.randint({a}, {b})`                         | `random.randint(<a>, <b>)`             |
| `range`                      | a, b?, c? | `range({a})` / `range({a}, {b})` / `range({a}, {b}, {c})` | `range(<args>)` in an `iterated` slot, else `list(range(<args>))` |

A builtin has the name that Python gives it. A name of its own, such as
`random_int` for `randint`, was rejected, because the chart writes the
Python name. A function couldn't take the other name, although the learner
never reads it.

`range` takes its arguments as Python's `range` does: `range(stop)`,
`range(start, stop)`, and `range(start, stop, step)` (`language.md`,
Semantics, Ranges). Its parameters are named `a`, `b`, and `c`, because no
single name fits the first argument. It is the stop when it is the only
argument, and the start otherwise.

`emitter.md`, Block definitions, says why `range` has two forms in Python.

Python calls a builtin of a module, such as `randint` of `random`, as
`<module>.<name>`. The parser accepts that spelling as the builtin's
alias, and the emitter adds `import <module>` (`emitter.md`).

## Methods (`key = "method:<name>"`)

A method is an expression that calls a method of a list or a dict:

| name     | on   | category | used as    | args            | notation                                      | Python                                         |
| -------- | ---- | -------- | ---------- | --------------- | --------------------------------------------- | ---------------------------------------------- |
| `append` | list | `lists`  | stmt       | value           | `{obj}.append({value})`                       | `<obj>.append(<value>)`                        |
| `insert` | list | `lists`  | stmt       | position, value | `{obj}.insert({position}, {value})`           | `<obj>.insert(<position>, <value>)`            |
| `pop`    | list | `lists`  | stmt, expr | position?       | `{obj}.pop()` / `{obj}.pop({position})`       | `<obj>.pop()` / `<obj>.pop(<position>)`        |
| `copy`   | list |          | expr       |                 | `{obj}.copy()`                                | `<obj>.copy()`                                 |
| `sort`   | list | `lists`  | stmt       |                 | `{obj}.sort()`                                | `<obj>.sort()`                                 |
| `get`    | dict |          | expr       | k, default      | `{obj}.get({k}, {default})`                   | `<obj>.get(<k>, <default>)`                    |
| `keys`   | dict |          | expr       |                 | `{obj}.keys()`                                | `list(<obj>.keys())`                           |

Every method block definition has `shape: "expr"`. Its receiver is the
`method` expression's `obj` slot. The receiver binds as an atom, as
`index`'s `list` does (Notation, The form of an expression).

A method used as `stmt` declares `statement: true` and a category. The
block menu lists it among the statements of its category (`editor.md`,
Block menu). Its entry inserts an `expr` statement that wraps the block
from `create()`, as the entry of a program's function wraps a call. Giving
a method statement `shape: "stmt"` was rejected. Every reader of `shape`,
such as the chart's notation and `migrate()`, would then take the method
expression for a statement.

The block menu labels the method statements by what each does to the
list:

| name     | label                     |
| -------- | ------------------------- |
| `append` | Add an item at the end    |
| `insert` | Add an item at a position |
| `pop`    | Remove an item            |
| `sort`   | Sort a list               |

The labels of `append` and `insert` share the verb `Add`, because a
learner chooses a step by what it does to the list. The label `Insert` was
rejected, because the row already writes the method before the label
(`editor.md`, Block menu).

`pop` is also an expression, because taking out an item to use it gives a
value. The value list offers it after a list as its entry `take` (Value
list entries). One block definition serves both uses, because Python has
one method for them.

A statement with a `wrapped` slot shows the lines of the expression in the
slot (Slots), when both of these are true:

- The expression's block definition declares `lines` (Editor lines).
- The expression passes a number of arguments that its parameters allow
  (Parameters).

Otherwise the statement shows its own line. The number must fit, because
each field of a method's line edits the argument at its parameter's place.
With another number, an argument would have no field, or a required
parameter would have no argument. For example:

- A call of a function shows `greet(name)`, on the statement's own line.
- An `insert` shows `list.insert(position, value)`.
- `nums.insert(5)`, typed into a call's line, keeps that line.

A call is an expression whose block definition declares `callee`. While a
`wrapped` slot contains a call, the statement shows the label and the help
of the call. It shows them in the block editor and in the names of its
fields (`editor.md`, Block editor). The learner never chose the label of
`expr`, because the block menu doesn't list `expr`. While the slot
contains anything else, such as a draft, the statement shows its own label
and help. For example: an `append` is named `Add an item at the end`, and
an `expr` statement whose call was cleared is named `Call`.

## Classes

The learner edits a class in its attribute table. The table lists the
attributes in order, and the learner adds, removes, and reorders them
there. Each attribute has a name and a default (`language.md`, Semantics,
Objects).

The emitter writes a class in this form:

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

A `[]` or `{}` default is written as `None`, and `__init__` makes the new
list or dict. Any other default is a literal. `__repr__` lists the
attributes in order, as `print` does (`language.md`, Semantics, Calls).

## Notation

The notation of a block is the text that the chart, the explanation line,
and the narration write for it. The block menu and the block editor write
a statement's lines instead (Editor lines). The block definition's
`notation(block)` gives it, with `{slot}` placeholders. The notation
column of the block definition tables shows it.

A notation is the same in every locale, because the learner reads a block
again at every step of a run, whatever their language.

The words that help the learner choose and understand a block definition
are in the learner's language (`pages.md`, Catalogs). They are the labels,
the help texts, and the words of the value list, the explanation line, and
the narration.

### Literals and operators

`text(block, slot)` writes a `literal` or an `operator` slot. By default,
it writes the slot's string value.

`num` writes `raw`.

`binop`'s `op` writes each operator as Python writes it (Symbols).

The notation of the `draft` block is its text (`language.md`,
Expressions, Drafts).

### The form of an expression

Every expression is one of these:

- an operator between or before its values: `i % 15`, `not done`
- a call: `len(nums)`, `f(x)`
- an item, a key, or an attribute: `nums[i]`, `d["a"]`, `node.next`
- a value

Except for its hints (Drawing), the words of a notation are Python's, such
as `and`, `not`, `len`, and `print`. No rule of the chart or the editor
therefore reads a translated word.

The value of a slot that declares `atom` binds as an atom, so an operation
there has parentheses, as in Python. For example: the list of an item, as
in `(a + b)[0]`.

Each `expr` slot of a block definition with a precedence declares `side`,
the side of its operator that the slot is on. Taking the first slot as the
left side was rejected, because a prefix operator's only slot is on its
right. For example: `not`'s `operand` is on the right, so `not (not x)`
keeps its parentheses.

The emitter, the chart, and the value line all read `atom` and `side`, and
write parentheses as `emitter.md`, Parentheses, says.

A block definition declares its `expr`, `exprs`, and `target` slots in the
order in which its notation shows them. The slot that the editor takes as
an expression's first is therefore the one the learner reads first
(`editor.md`, Value list, Choosing). A function that reads the slots in
the notation's order was rejected. Each reader of the first slot would
then have to choose between the declared order and that function.

### Symbols

Comparison and arithmetic are written with Python's symbols, such as
`==`, `!=`, `<=`, `*`, and `/`. These were rejected:

- The symbols of school, such as `=`, `≠`, `≤`, `×`, and `÷`, because the
  learner would read one symbol and type another.
- An operation in words, such as `(remainder of i divided by 15) == 0`. It
  needs parentheses of its own, and it carries one language's word order
  into every translation. The learner would also have to give it up for
  Python later.

A variable gets a value with `←`, because a learner can read Python's `=`
as an equation. For example: `total ← 0`. A first assignment is written
the same way, because Python has no other form for it. A separate `create`
form would draw one statement in two ways.

A swap joins its two places with `↔`, as an assignment uses `←`. For
example: `nums[j] ↔ nums[j + 1]`. These were rejected:

- A call, such as `swap(nums[j], nums[j + 1])`, because Python has no
  `swap` function. The learner would look in Python for a call that isn't
  there.
- Python's exchange, such as
  `nums[j], nums[j + 1] ← nums[j + 1], nums[j]`, because it writes each
  place twice. The learner would have to check that both sides name the
  same two places.

### Calls and statements

A builtin and a method are written as calls, named as Python names them.

A builtin of a module is written with its module, as Python calls it. For
example: `random.randint`. Writing `randint` alone was rejected, because a
value line and the `Python` tab write the module. The learner would then
read one call in two forms.

`print`, `return`, `break`, and `continue` are written as Python writes
them.

In the `Python` tab, `←` becomes `=` (`emitter.md`).

### Drawing

The items of an `exprs` slot, a call's arguments, and a function's
parameters are separated by `, `, as Python separates them, in every
locale.

A slot still to fill is written as its hint, not as `…`. A hint says what
goes there, and `…` says only that something is missing.

A slot's hint is:

- for a slot of a statement, or the `obj` slot of a method that
  declares `statement`: its `hint` (Statements; Methods)
- for an argument of a call of the program's or a module's function, or
  of a method that declares `statement`: the parameter's name
- for any other slot of an expression: `value`

For example:

- An assignment whose value is an empty slot is drawn `total ← value`.
- A new `insert` is drawn `list.insert(position, value)`.
- The explanation line writes `dp[value]`, not `dp[position]`.

The hint of an expression's slot is `value`, not a word of its own. The
operation's name beside it already says what the value is for. For
example: the explanation line writes `Item at a position` beside
`dp[value]` (`editor.md`, Explanation line).

A hint is a word of the notation, so it is the same in every locale
(Notation). A hint in the learner's language was rejected, because a
chart node would then hold that language beside the notation, in two
typefaces (`pages.md`, Typefaces).

A block is drawn exactly as its notation writes it, with no capital letter
added.

## Flow

A block definition's `flow` states its part of the flow graph
(`language.md`, Flow graph): its chart nodes, the edges between them,
and its regions. The chart draws that part (`chart.md`,
Shapes), and the runner walks it (`interpreter.md`, Runner). A statement
block definition without `flow` is one box, whose visit runs its `run`.

- `if` declares `{ branch: { cond: "cond", yes: "then", no: "else" } }`:
  a diamond that evaluates `cond`, the regions `then` and `else`, and
  their merge.
- `while` declares `{ loop: { cond: "cond", body: "body" } }`: a diamond
  that evaluates `cond` at each check, the region `body`, and a back edge
  to the loop's top.
- `each` declares
  `{ each: { var: "var", values: "values", body: "body" } }`: a check, a
  take, the region `body`, and a back edge to the loop's top. The check
  takes the next of the values of `values`, and the take stores that
  value at the target of `var`.
- `break` declares `{ jump: "exit" }`, `continue` declares
  `{ jump: "next" }`, and `return` declares `{ jump: "end" }`. Each is a
  box whose edge leads where control goes: out of the innermost loop
  around it, into that loop's next pass, or to `End`.

`if`, `while`, `each`, `break`, and `continue` declare no `run`. The
runner, not the block, chooses the next chart node from the edges. The
`run` of `return` evaluates its value and gives it as the routine's value.

A `run` that controls its own passes, beside a declaration of the chart,
was rejected. The two would describe one block's control flow twice, and
the chart could draw a chart node that the run never visits.

A block definition whose `flow` is `loop` or `each` is a loop: its
`body` is a loop body (`requires`; `E_BREAK_OUTSIDE`).

The check and the take of `each` have these notations (`chart.md`, Shapes,
Loops):

| check               | take             |
| ------------------- | ---------------- |
| `next in {values}`  | `{var} ← next`   |

`next` names the value that the check takes. The word comes from Python's
`next()`, which gives a `for` its next value.

The chart draws the check as it draws every diamond's condition
(`chart.md`, Shapes, Diamonds). For example: `next in range(1, n + 1)`.

## Editor lines

A statement block definition declares `lines`, and so does a method that
declares `statement`. They are the lines of the block editor below its
caption line (`editor.md`, Block editor). Each line is a notation that
writes the step as Python does, with its keyword. It has a placeholder for
each slot, or for each parameter of a method.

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

A line has no label. It reads as the block menu's row that inserted the
block, with a field in place of each hint (`editor.md`, Block menu). A
label before each line, such as `Assign` or `Condition`, was rejected,
because it repeated the menu's row. The line's keyword or its first field
already says which step it is.

Reading the lines from the block's notation was rejected. The notation of
`if` and `while` is their condition alone, as their diamonds draw it
(Statements), but their lines start with their keywords.

In a method's line, the receiver and each parameter are fields. The
method's name and its brackets are text between them, as `←` is in an
assignment's line. The learner therefore fills only the parts and can't
type over the method's name. One field for the whole call was rejected. It
contained `.append()` with the caret before it, so the learner typed the
list before a dot and moved into the brackets by hand.

## Value list entries

An expression block definition declares its entries of the value list in
`entries` (`editor.md`, Value list):

- The value list offers an entry with `on` after a value of those kinds
  (`language.md`, Kinds). The entry takes that value as its first
  expression. In the table, `any` means every kind.
- The value list offers an entry without `on` where a value is expected.

Each block definition declares its own entries, because one block
definition can serve several groups. For example: `binop` is `Add`,
`Equals`, and `And`.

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

An entry's label says what the entry does or gives, in words for a learner
who has never programmed. For example: `Add`, `Number of items`. A label
that repeats the entry's form, such as `len`, was rejected, because the
row already writes the form beside the label (`editor.md`, Value list).

No label of `compare` names a kind, and neither does the label of `in`.
`Is in a list` was rejected, because the entry tests a dict and a text as
well.

The entry of `method:pop` has a name of its own, `take`. The block
definition's own label names the statement that the block menu inserts
(Methods).

`binop` entries preset `op`, and `bool` entries preset `value`. The entry
`empty` of `list` presets no item. The block definition's own label,
`List`, names a list with items.

No two entries name the same keys, so typed keys name one entry at
most.

The help of `and` says that it is true when both sides are. The help of
`or` says that it is true when one side or both are. In everyday English,
"or" often means only one.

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

The kind of a `var` is its variable's (`language.md`, Kinds).

Where neither gives a kind, the expression has no kind. The value list
then offers every entry, but a wrong kind would hide entries that apply.

`index`, `key`, `attribute`, and `method:pop` have no kind, because the
kind of a list or a dict doesn't name the kind of its items
(`language.md`, Kinds).

`call:range` declares `items: "number"`, because every value of a range
is a whole number.

## Verification

Each block definition has these tests:

- one that asserts its exact notation, its exact Python text, and a
  statement's hints, as the tables of this file give them
- one that asserts its event sequence and result
- one per rule filed under it (`language.md`, Semantics)
- where it can fail, one error case
