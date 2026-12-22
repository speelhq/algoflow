# Emitter

The emitter writes a program as a Python file, together with the file's
line map. This file states the emitter's interface, the Python that the
emitter writes, and what a block definition gives the emitter.

## Interface

`emit` returns the program's file, its line map, and the modules'
files (Modules):

`emit(program, inputs: Record<Name, Data>, modules: Module[]): { code: string; map: Record<NodeId, { start: number; end: number }>; modules }`

The line map gives the lines of each statement and function:

- Its lines are 1-based and inclusive.
- A compound statement maps to its header line.
- An `if` written as `elif` maps to its `elif` line.
- The entry of a statement with a caption starts at its comment line.
- `else:` has no entry.

## The generated language

Python is the only language that the emitter writes. JavaScript was
rejected, because a JavaScript file would either give different results or
call helper functions that the program doesn't have. JavaScript differs
from Python in these ways:

- It has one number type, not `int` and `float`.
- `-7 % 2` is `-1`, not `1`.
- It has no `//`.
- `in` on an array tests indices, not values.

## File layout

The file contains these sections, in this order:

1. the `import` lines, then one `from <name> import a, b` line for each
   module that the program uses (`modules.md`, Resolution)
2. the classes
3. the functions
4. the inputs and then `main`, as one section

The emitter leaves out an empty section.

Two blank lines separate a class or a function from what is next to it.
One blank line separates any other two sections.

The `from` lines are in the order of the modules' names. Each `from` line
lists its names in the order that the program first uses them.

The emitter writes each input as an assignment of its value in `inputs`.
The assignments are in the order that the program declares the inputs.

In this example, `...` marks the code that the example leaves out:

```python
import random
from heap import heap_push, heap_pop


class Value:
    ...


def backward(root):
    ...


nums = [5, 3, 1, 4, 2]
n = len(nums)
for i in range(n - 1):
    for j in range(n - 1 - i):
        if nums[j] > nums[j + 1]:
            nums[j], nums[j + 1] = nums[j + 1], nums[j]
print(nums)
```

Each emitted file:

- uses 4-space indentation
- has no trailing whitespace
- ends with one newline

## Expressions

`unparse(expr)` writes one expression as text for the value line
(`editor.md`, Value line). The parser reads that text back (`parser.md`,
Round trip). The text is the same as in a file, except that `iterated` is
always true (Block definitions). A `range` call is therefore
`range(<args>)` in every slot. The block language has no `list` builtin,
so `list(range(5))` in a value line would fail to parse.

The emitter writes a draft (`language.md`, Expressions, Drafts) as its
text, so the `Python` tab shows the text that the learner is correcting.

The emitter writes a draft with no text as `...`.

### Parentheses

The emitter writes parentheses around a child expression only in these
two cases:

- The child's precedence is lower than its parent's.
- The two precedences are equal, and the parent's operator doesn't
  associate to the child's side.

An operator doesn't associate to these sides:

- the right of a left-associative operator
- the left of `**`, which is right-associative
- either side of a comparison or `in`, which are non-associative

The precedence levels, from low to high:

1. `or`
2. `and`
3. `not`
4. comparisons and `in`
5. `+ -`
6. `* / // %`
7. unary `-`
8. `**`

The emitter also writes parentheses around an `int` literal before a `.`,
such as `(1).append(5)`. Python reads digits and a `.` after them as a
float.

### Literals

The emitter writes each literal as its Python text:

- `num`: its `raw` text
- `str`: its text in double quotes, with `\\ \" \n \t \r` escaped and
  any other control character written as `\xNN`
- `bool`: `True` or `False`
- `none`: `None`

## Block definitions

A block definition writes the Python of its blocks with `python()`, and
the emitter puts the results together.

- A statement block definition's `python()` returns `PyLine[]`, where
  `PyLine = string | { region: Stmt[] } | { stmt: Stmt; lines: PyLine[] }`.
- An expression block definition's `python()` returns text.

The emitter flattens the lines and records the line map. It:

- indents each `{ region }` entry by one level
- writes `pass` for an empty region
- writes each `{ stmt, lines }` entry at the current indentation, as the
  lines of `stmt`, with `stmt`'s caption and map entry

`python()` receives this context:
`EmitContext = { expr(e): string; slot(block, name): string; region(stmts): PyLine; iterated: boolean }`.

- `slot` writes the value of a slot. When the slot declares `atom`
  (`blocks.md`, Notation), `slot` writes parentheses around an operation.
  When the slot declares `side`, `slot` applies the parentheses rule to
  the value, as the child on that side of the block (Parentheses).
- `iterated` is true while `python()` writes the whole value of a slot
  that declares `iterated` (`blocks.md`, Slots). It is false inside that
  value.

`call:range` writes `range(<args>)` where `iterated` is true, and
`list(range(<args>))` anywhere else. A run stores a range as a list,
unless a loop takes its values one at a time (`language.md`, Semantics,
Ranges). Python's `range` is no list: `print(range(3))` prints
`range(0, 3)`. Writing `list(range(<args>))` everywhere was rejected,
because Python programs write `for i in range(n):`.

The emitter writes a target as it writes any other expression
(`language.md`, Statements, Targets).

The emitter writes a statement's caption (`language.md`, Captions) as the
comment line `# <caption>`. The comment line comes before the statement,
at the same indentation.

When an `else` region contains one `if` and nothing else, the emitter
writes that `if` as `elif <cond>:`, at the outer `if`'s indentation. It
writes any other `else` region that isn't empty under `else:`. Indenting
the inner `if` under `else:` was rejected, because each further decision
would then be one level deeper than Python programs write it. For
example, the solution of `fizzbuzz`:

```python
for i in range(1, n + 1):
    if i % 15 == 0:
        print("FizzBuzz")
    elif i % 3 == 0:
        print("Fizz")
    elif i % 5 == 0:
        print("Buzz")
    else:
        print(i)
```

The comment line of an `elif` with a caption is above the `elif` line, at
the same indentation.

## Modules

The emitter writes each module as a file of its own, and the program's
file imports from it.

The `modules` argument lists the modules that the program uses
(`modules.md`, Resolution). It is empty when the program uses none.

The returned `modules` contains one entry for each module:
`Array<{ name: Name; code: string; map: Record<NodeId, { start: number; end: number }> }>`.
Inlining a module's functions into `main.py` was rejected. The `Python`
tab would then show one program, while the canvas and the path bar show a
program and a module.

The emitter lays out a module's file like the program's file (File
layout), without inputs or `main`.

`emit(module)` writes a module's file alone, with its `map`.

The emitter writes a call of a module function unqualified, such as
`heap_push(h, x)`. A qualified call was rejected, because
`heap.push(h, x)` has the form of a method call.

## Verification

A fixture of 200 expressions checks that the emitter writes each of them
as the expected text under the parentheses rule (Parentheses).
