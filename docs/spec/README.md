# Specification

The spec states what must be true of AlgoFlow and of its code. The code,
the tests, the issues, and the skills cite it. `CLAUDE.md`, Sources of
truth, asks whoever changes an area to read the area's file first.
This file says how the spec is organized and written.

## Files

The spec has one folder per area, and each folder holds that area's files:

| Folder        | File             | Defines                                                         |
| ------------- | ---------------- | --------------------------------------------------------------- |
| `scope/`      | `scope.md`       | product scope, the learner, curriculum, acceptance              |
| `language/`   | `language.md`    | AST types, data model, semantics, validation, edits, kinds      |
| `blocks/`     | `blocks.md`      | every block definition: slots, Python output, notation, flow, value list entries |
| `runtime/`    | `interpreter.md` | runner, events, runtime errors, driver, CPython check           |
|               | `emitter.md`     | the Python emitter                                              |
|               | `parser.md`      | the expression parser                                           |
| `ui/`         | `pages.md`       | pages, panel, first launch, keyboard, messages and i18n         |
|               | `chart.md`       | the chart                                                       |
|               | `editor.md`      | the block menu, the block editor, value lines                   |
|               | `run.md`         | running and submission                                          |
|               | `views.md`       | the views of the `Result` tab                                   |
| `challenges/` | `challenges.md`  | challenge schema, study plans, every built-in challenge         |
| `modules/`    | `modules.md`     | modules: schema, resolution, pages, operations, storage, built-in modules |

## Language of the specification

This section states which language the spec uses and how it writes a
label.

### English and Japanese

The spec uses English for its text, its identifiers, its sentences, and
its example strings. English is the development locale: `en.json` and the
`en` fields hold it.

Japanese is a translation of the English. It exists in three places only:

- `src/i18n/ja.json`
- the glossary `src/i18n/glossary.json` (`pages.md`, Catalogs)
- the `ja` fields of challenge, plan, and module files

The spec refers to a Japanese text by its key, and to a glossary word by
its English term.

### Labels

When a `ui/` file quotes a label, it quotes an `en.json` text. `ja.json`
holds the same key with the Japanese text (`pages.md`, Catalogs).

The spec writes a control's label in one of two ways:

- When a sentence lists what the screen shows, it writes the label in
  full, with its symbol. For example: `← Problems`.
- Any other sentence names the control without its symbol. For example:
  `Problems`.

## Statements

A statement is a paragraph, a list item, or a table row under a heading.
Every statement has these properties:

- It is in the present indicative. For example: "The emitter writes
  4-space indentation".
- It is mandatory. The word "may" marks an option.
- A new statement states one rule that one test can establish.
- It names no release, schedule, or status, and it records no history.
- It describes behavior, not a look (Look).
- No other statement in the spec says the same thing (One place).
- It follows `CLAUDE.md`, Writing.

### Look

A statement says what the application shows and what it does. How
something is drawn is a look, and a look stays out of the spec:

- a size or a space
- a color or a line style
- a typeface or a font weight
- a style class or a CSS variable

These belong in a statement:

- which text, value, or icon a screen shows, and when
- which side a thing is on, and in what order things appear
- what a press, a touch, a key, or a drag does, including a distance or a
  time it depends on

For example, the spec says that `Stop` comes right after `Skip`. The
space between them is a look.

A design records how a screen looks, and so does its screenshot once the
screen is built. `docs/design/README.md`, Looks, records what neither can
show: the looks that every screen shares, and the looks that were
rejected.

### One place

Each rule is written once, in the file for its area (Files). Any other
file that needs the rule refers to it (References). Two copies of a rule
drift apart, and then nobody knows which one is right.

### Form

A paragraph holds one rule with its exceptions.

These are parallel statements:

- the cases of a rule
- the fields of a record
- the controls of a bar
- the steps of a procedure

Parallel statements are a list or a table, because a reader scans
parallel items and reads a rule as prose.

An example comes after its rule, in its own sentence or code block. A
short list of code spans after "such as" can stay inside the sentence.

A parenthesis holds only a reference or a key.

Statements carry no numbers. A handle (References) already finds the
statement, the code, and the tests in one search. A number would have to
be kept in step with all three.

### References

A statement refers to another statement in one of three forms:

- When both are in one file: by the other statement's heading.
- When the other statement is in another file: by its file and its
  heading. For example: (`language.md`, Scope).
- When it refers to a whole file: by the file alone.

A paragraph refers to a statement once, in the first sentence that rests
on it.

The spec punctuates a reference in three ways:

- A comma separates a heading from the heading it sits under. For
  example: (`language.md`, Semantics, Lists).
- A semicolon separates two references. For example: (`views.md`;
  `run.md`, Narration).
- A reference inside a sentence takes a comma after its heading, because
  nothing else marks where a heading of several words ends. For example:
  as `pages.md`, Values on one line, states.

A handle is a name that the code, the tests, and the spec share. For
example: an error code, a block key, a message key, or a function or type
name.

The spec, and every document that cites it, refers to a handle by the
handle alone.

A reference names a heading without the handles in parentheses that end
it. For example: (`language.md`, Semantics, Lists) names the heading
Lists (`swap`, `method:copy`).

A heading in a reference ends at a comma, a semicolon, a colon, a
period, or a closing parenthesis. The end of a line or a table cell ends
it too.

`pnpm check` fails on a reference to a heading that the cited file
doesn't have. It reads two forms as references:

- In a Markdown or TypeScript file: a file's name, a comma, and a word
  that begins with a capital letter. The file is a spec file,
  `CLAUDE.md`, `ARCHITECTURE.md`, or `docs/design/README.md`. A further
  comma leads to a heading under the one before. A semicolon leads to
  another heading of the same file.
- In a spec file's prose, outside code: a parenthesis that opens with a
  capital letter. It refers to a heading of that file.

### Checked wording

`pnpm check` also reads the prose of the spec files, except the files
that `NOT_REWRITTEN` in `scripts/lib/prose.ts` lists. It fails on:

- a sentence of more than 25 words
- a length in `rem` (Look)
- a Tailwind class that gives a size, a space, a color, a line, or a
  typeface its value (Look)

A code span counts as one word. A reference in parentheses counts as
none.

A length in `px` passes, because a touch, a drag, or the viewport can
need one. The reviewer decides whether it is a look.

### Citations from outside the spec

When a pull request or a review finding cites a statement, it quotes the
statement's sentence and names its file and heading.

An issue cites each statement it rests on by its file and heading. The
spec changes while an issue waits, so a quote would go stale.

An issue quotes only these three things:

- the part of a statement that a defect contradicts
- the statements and recorded reasons that constrain a decision
- the statements that the work changes

A reader decides or checks from those words, and a heading alone doesn't
find a part inside a table row.

`pnpm citations [n …]` reads the open issues, or the issues it names, and
fails on an issue that holds one of these:

- a reference, in the first form that `pnpm check` reads (References),
  to a heading that the cited file doesn't hold
- a quote that the cited file doesn't hold. A quote is a text in straight
  double quotation marks (`"`). The parenthesis after it opens with the
  name of a file that a reference may cite.

An ellipsis in a quote stands for words left out, so the file holds the
quote when it holds each part, in the quote's order.

## File layout

Each file opens with one paragraph. The paragraph says what the area is
and what the file states.

A `##` section states one part of the area and opens with what that part
is for.

When a part has several pieces, its section splits into `###` sections,
one per piece. The `##` heading stays, so every citation of it stays
valid.

When a file's statements carry test obligations of their own, the file
ends with a `Verification` section. That section states only those
obligations.

## Reasons

Most statements need no reason. A statement carries one in two cases:

- A reader would otherwise be likely to change it to an alternative that
  was rejected. The reason names that alternative.
- It rests on a constraint that neither the code nor the configuration
  shows. The reason names that constraint.

An alternative was rejected only if it is one of these:

- an option that the developer turned down
- something the application did before
- what Python or another part of the application does in the same place

An alternative that nobody raised stays out of the spec, however likely it
seems to the writer.

The reason itself is one that the developer gave or approved, or a fact.
A reader can check a fact in the code, in Python, or in the challenges.
Don't write down a guess.

The reason comes right after the statement and ends the paragraph. Only an
example may follow it. When several alternatives each have a reason, they
form a list after a sentence that ends in "were rejected:". For a table
row, the reason comes after the table and names the row.

A reason does none of these:

- restate the statement
- tell how the statement came about
- defend what a test or a check already enforces

When a statement changes, its reason changes with it.

## Commitments

The spec keeps three commitments:

- the block language is small, and it is a subset of Python
- the type of a value alone chooses its view
- the generated Python is the reference for behavior
