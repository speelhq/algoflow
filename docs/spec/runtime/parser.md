# Parser

The parser reads one Python expression as an `Expr`. The emitter's
`unparse` writes an `Expr` back as text (`emitter.md`). This file states
the grammar that the parser reads, the errors that it reports, and what it
finds in the text before a caret.

## Grammar

`parse` reads one expression, or reports a parse error:

`parse(text): Expr | ParseError`

Whether a text parses depends only on the text and the registry, not on
the program. An edit elsewhere therefore never turns a draft into a value,
or a value into a draft (`language.md`, Expressions, Drafts).

The parser reads this grammar:

```
expr     := or
or       := and ("or" and)*
and      := not ("and" not)*
not      := "not" not | cmp
cmp      := arith (("==" | "!=" | "<" | "<=" | ">" | ">=" | "in") arith)?
arith    := term (("+" | "-") term)*
term     := factor (("*" | "/" | "//" | "%") factor)*
factor   := "-" factor | power
power    := postfix ("**" factor)?
postfix  := atom ("[" expr "]" | "." NAME | "." NAME "(" args ")" | "(" args ")")*
atom     := NUMBER | STRING | "True" | "False" | "None" | NAME
          | "[" args "]" | "{" (expr ":" expr ("," expr ":" expr)*)? "}" | "(" expr ")"
args     := (expr ("," expr)*)?
```

The text of an `exprs` slot is the slot's values separated by commas
(`language.md`, Expressions, Drafts). The parser reads it as `args`.

In a string, the parser decodes these escapes as CPython does:

- `\\`, `\'`, `\"`, `\a`, `\b`, `\f`, `\n`, `\r`, `\t`, and `\v`
- a backslash and one to three octal digits, such as `\101` and `\0`
- `\x` and two hex digits, `\u` and four, or `\U` and eight, of a code
  point that is no surrogate, such as `\u00e9`

A string with any other escape that starts with `\x`, `\u`, `\U`, or
`\N` gives `E_PARSE_SYNTAX` at the string's token:

- one with too few hex digits, such as `\x4`, or one past `\U0010FFFF`.
  CPython refuses both.
- `\u` or `\U` of a surrogate, `D800` to `DFFF`. The application reads
  two surrogates in a row as one character, and CPython reads two.
- `\N`, such as `\N{BULLET}`. It names a character in CPython, and
  decoding it would need a table of every Unicode character's name.

A backslash before any other character stays in the string, as in
CPython. For example: `"\q"` contains a backslash and a `q`.

A text that the parser reads is one line (`editor.md`, Value line), so
no backslash in it comes before a line break.

A number literal that CPython rejects gives `E_PARSE_SYNTAX`. For
example: `0777`.

These literals give `E_PARSE_SYNTAX` at their token:

- an int literal outside the int range (`language.md`, Run-time values,
  Int range)
- a float literal beyond the largest float. Python reads it as `inf`, and
  the JSON of a stored program would turn `inf` into `null`.

`migrate()` rejects the same literals in a stored program
(`language.md`, Data, Faults that `migrate()` rejects).

A construct whose block definition isn't in the registry gives
`E_PARSE_SYNTAX` at its token, so the registry alone determines what the
language accepts. The construct would otherwise fail later, in `unparse`,
`validate`, or `run`, with an error instead of a diagnostic. For example:
`[1, 2]` and `xs[i]` parse only while their block definitions are
registered.

The parser reads no Python statement, for these reasons:

- A learner who can type Python doesn't need blocks.
- The `Python` tab (`pages.md`, Panel, Python tab) is the way from blocks
  to text.
- The block language is a strict subset of Python, so most pasted
  Python would fail without a clear diagnostic.

## Calls

The parser reads `NAME(...)` by the form of `NAME` (`language.md`,
Identifiers), whatever the program defines:

- a class name: a `new` of that class
- the name of a builtin: a call of the builtin
- any other name: a call of the program's function `NAME`

`validate()` resolves the call or the `new` (`language.md`, Scope,
Resolving a call). It reports a name that resolves to nothing as
`E_UNKNOWN_CALL`.

The parser reads `a.b(...)` as a call of one of these:

- a method in `blocks.md`
- the builtin that declares `a.b` as an alias (`blocks.md`, The block
  definition). For example: `random.randint`.

Any other `a.b(...)` gives `E_UNKNOWN_CALL`.

## Reading before a caret

`readBefore(text): CaretReading` reads a text that ends at the caret. A
value line uses the reading for its lists and its explanation line
(`editor.md`, Value list; Explanation line).

The caret's text is the text after the innermost parenthesis or bracket
that is still open, or the whole text when none is open. The reading
says:

- whether the caret is inside a text: after an opening `"` or `'` that no
  matching quote closes
- whether a value is expected: the caret's text is empty, or ends with an
  operator or a `,`
- the expression that ends at the caret: the largest expression at the end
  of the caret's text
- the value just before the caret: the largest expression that ends at the
  caret and binds as an atom (`blocks.md`, Notation, The form of an
  expression)
- the operation that has the caret in one of its slots, and that slot

When a value is expected, the parser puts an empty slot at the caret to
find the operation. It also closes each open parenthesis and bracket. For
example: in `dp[`, the caret is in the `index` slot of `dp[]`.

The parser reads the largest expression at the end of the text, not the
whole text. A text that fails to parse earlier on would otherwise give no
value before the caret. For example: in `a b + c`, the expression that
ends at the caret is `b + c`.

A text can end with no expression and expect no value. No expression then
ends at the caret. For example: `a.`.

## Errors

The parser reports one of three codes:

- `E_PARSE_CHAIN`: a chained comparison
- `E_PARSE_SYNTAX`: any other syntax error
- `E_UNKNOWN_CALL`: an `a.b(...)` that names no method and no builtin's
  alias (Calls)

Each error has a `position`, where the parser stops. A value line uses it
to underline a draft's text (`editor.md`, Value line, Drafts).

## Round trip

For an expression `e` that neither is nor holds a draft (`language.md`,
Expressions, Drafts), `parse(unparse(e))` is `e` apart from each `NodeId`.
`unparse(parse(s))` is therefore a fixed point of `unparse ∘ parse`.

The round trip compares expressions, not texts, because a text doesn't
show that its meaning has changed. For example: `a - (b - c)` written as
`a - b - c` parses, and `unparse` writes the same text again.

## Verification

- A property test generates 1,000 expressions and checks the round trip
  (Round trip) on each.
- Each parse error code has a test.
