# Designs

A design draws how a screen, or a state of one, looks before it is built.
It records the look the developer chose and how it maps to the spec
(`docs/spec/ui/`), which states how the screen behaves. Where they differ,
the spec is the decision. A session that finds an option better than
either proposes it (`CLAUDE.md`, Judgment).

Once a screen is built, its screenshot in `e2e/screenshots/` records how
it looks, because a pull request's diff, a review bot in CI, and anyone
the Design artifact isn't shared with can't open a design. Nobody changes
a built screen's design again. A new look for a built screen is a new
design, and once it is built, the table below names it in place of the
old one.

A design doesn't record the options the developer rejected, because a
pull request's diff can't show a design. The spec records a rejected
behavior with its reason (`docs/spec/README.md`, Reasons). Looks, below,
records a rejected look.

## The Design artifact

Every design lives in one claude.ai Artifact of the Design type,
[AlgoFlow Screens](https://claude.ai/artifact/SD2jKu4HfkPTh4CoeS7Tpe),
called the Design artifact. Only this file holds its link, so a change of
address is made in one place. Only its owner and the people it is shared
with can open it.

A session reads a design through this link, with its Artifact tool.

The Design artifact holds these pages:

| Page                 | Holds                                                        |
| -------------------- | ------------------------------------------------------------ |
| `Screens`            | a design of each screen and state, in the table below        |
| `Block editor lines` | the block editor's lines, one per statement block definition |
| `Chart branches`     | the chart's branches and conditions, in build mode and in run mode |
| `Loops and steps`    | the loop over values, its check and take, and a step as one visit of a chart node |
| `Touch`              | a long press that shows a block menu entry's help or an icon's name |
| `Variables`          | `Variables` in the `Result` tab: one row per variable, a long row cut at the panel's edge, a list's items opened under its row, and the text that a step read or wrote lit |
| `List methods`       | the list methods in the block menu, their lines in the block editor, and their steps in a run |
| `Block menu`         | each block menu row as the step that Python writes, then what it does; every row of the menu and of the value list; one heading style across the app |
| `Run bar`            | the run bar's buttons, with their edges shown and `Stop` beside `Skip` |
| `Button spacing`     | the rows of buttons whose press areas of 44 px don't overlap |

An issue or the spec names a design by its page and its title. For
example: the design `20 Run: the controls over the chart, the step in Result`
on the page `Screens`.

## Making a design

A session makes a design in these steps:

1. Write what the learner does on the screen, and what the learner must
   be able to tell on it at a glance.
2. List what a learner already knows from everyday applications that
   applies to the screen, such as a field that takes typing, gray text in
   an empty field, and a red border with its reason. Name the component
   of `src/ui/primitives` that already draws each one.
3. Find how other tools solve the same problem, from each tool's own
   documentation or screens rather than from memory, and write what to
   take from each and what not, with the reason.
4. Judge the screen as it is built now, from its screenshot and its code,
   against what step 1 wrote.
5. Draw each option in the same set of states.
6. Before showing an option, check it against step 1, the words the
   catalog already holds, the spec, and every unbuilt design that draws
   the same part.
7. The developer decides.
8. Propose the change to the spec, file the issues the work needs, edit
   each open issue whose body the decision changes, and apply the chosen
   look to the unbuilt designs checked in step 6.

A session that finds a better step proposes it to the developer
(`CLAUDE.md`, Judgment).

A session draws each option it proposes as a design in the Design
artifact, on a page named for the part of the screen. Once the spec or
Looks gives the reasons for the rejected options, the session removes
their designs, so a design shows only the chosen look.

A new screen, or a new look for a built one, goes through the steps above
before it is built (`CLAUDE.md`, Judgment).

A new state of a screen needs no design when the looks around it already
settle its own. Its pull request shows its screenshot, and the developer
decides its look there. Drawing such a state first was rejected, because
the designs drawn that way fell behind the app.

## Looks

This section records the looks that no design or screenshot can show: a
look that every screen shares, and a look that was rejected. Each has its
reason, as a statement of the spec does (`docs/spec/README.md`, Reasons).

- On the chart and in the editor, a variable is a bold word in the variable
  color. A box around it was rejected, because a box would cut the block
  into pieces.
- A hint is gray and never bold, so it never reads as a variable
  (`docs/spec/blocks/blocks.md`, Notation, Drawing).
- The taken-path color marks the path of a run, and the selection color
  marks the current chart node (`docs/spec/ui/run.md`, Path and marks). A
  `Run` in one of these colors was rejected, because it would read as a
  mark.
- The mark of a diagnostic is a white triangle with a red outline and a
  red exclamation mark (`docs/spec/ui/chart.md`, Editing on the chart,
  Diagnostics). It matches the ✓ and the × of a comparison, which are
  white with a colored outline. A filled red triangle was rejected, because
  it stood out too much while the learner still builds the program. A red
  dot was rejected, because a breakpoint is a red dot too.
- A space that set `Stop` apart from the step buttons was rejected,
  because `Stop` acts on the run as they do (`docs/spec/ui/run.md`, Run
  bar, Controls).
- Every diamond of the chart has one size, whatever its condition. A diamond
  sized to its text was rejected, because a long condition would widen it
  and move every edge around it.
- A chart node's ring has the color of the edges. A ring in the border color
  was rejected, because it is too faint on the chart's muted canvas.
- In the block menu and the value list, a hint is in a box of the muted
  color. Gray text alone was rejected, because a hint then looked like a
  heading.
- A disabled block menu entry is at half opacity, as every disabled control
  is. A disabled entry in gray text was rejected, because a hint is gray
  too.
- The widths of the block menu and the block editor are in rem, as their
  text, fields, and padding are. A width in px was rejected, because a line
  would break when a learner enlarges the browser's font size.
- A field of the block editor has as much space inside its border as a row
  of the value list. The space of the application's other inputs was
  rejected. The space inside each field then outweighed the space between
  the line's parts, and the line no longer read as one statement.
- In `Variables`, a step highlights the text of a line, not the whole line
  (`docs/spec/ui/pages.md`, Result tab). The highlight goes from the label
  to the value's last character, or to the closing mark of a cut value. It
  reaches 4 px past each end of the text. These were rejected:
  - the whole line, because two highlighted lines next to each other joined
    into one band. The two items that a comparison read looked like one
    place.
  - the value alone, as the Variables view of VS Code highlights it,
    because the highlight marks a place. For a value of one character, it
    would also be too small to find.

### Typefaces

The typefaces tell a program's code from the words around it.

JetBrains Mono draws:

- every chart node's text, a caption included
- the lines of `Output` and `Expected`
- code

Code is:

- a notation, a value line, the form that a value list row writes, and a
  value on one line (`docs/spec/ui/pages.md`, Values on one line)
- the `Python` tab, and a challenge text's `` `code` ``
  (`docs/spec/ui/pages.md`, Panel, Problem tab)
- the code in the narration and in the explanation line
  (`docs/spec/ui/editor.md`, Explanation line)

Geist draws words: a catalog's text, a caption in its field, and the words
of a sentence that contains code. A label, a `help` text, a kind, a count,
and `Yes` or `No` are words. An error's message is words throughout, in the
narration too, because the block editor and the chart draw it in Geist.

The narration and the explanation line draw their code as the `Problem` tab
draws a challenge text's `` `code` ``. Code then looks the same in every
sentence of the page. Their code is:

- in the narration (`docs/spec/ui/run.md`, Narration): each part of the
  sentence that is a notation, a name, a location, a value on one line, or a
  `print`'s text. The words for a list or a dict that no variable references
  aren't code, such as `a list` before `[1]`.
- in the explanation line: a key to type, the name of a variable or a
  function, an operation's notation, the statement where a variable first
  gets a value, a word that matches nothing, and the closest name to that
  word

These were rejected:

- Geist for code, because it draws `l`, `1`, and `I` nearly alike
- Geist for a caption on its chart node, because the chart would then draw
  its chart nodes in two typefaces

JetBrains Mono draws no ligature. A ligature would draw `!=` as `≠` and `<=`
as `≤`, the symbols of school that `docs/spec/blocks/blocks.md`, Notation,
Symbols, rejects.

JetBrains Mono also draws the `←`, `→`, and `↔` in the text that Geist
draws. Geist has none of them, and a fallback font draws them differently on
each system.

Every character of every catalog text lies in a `unicode-range` of a face
that the page loads, so no catalog text is drawn in a fallback font.

### Headings and lines

Every section of the panel and every group of a list starts with a heading.
The heading is 0.75 rem (`text-xs`), uppercase, with wide tracking
(`tracking-wide`), semibold, and in the muted color. Semibold is the weight
of the page's titles, and the small size and the muted color keep a heading
below what it names. A heading of regular weight was rejected, because it
read as a hint or a label, which are gray too. For example, these are
headings:

- in the `Problem` tab: `Example`, `Hints`, and `Solution`
- in the `Result` tab: `Case`, `Step`, `Variables`, `Output`, and
  `Expected`
- in the block menu: `Loops`
- in the value list: `Calculate`

A caption inside one box names a part of that box and isn't a heading. It
keeps the box's size and weight. For example: `Variables` inside `Example`.

Inside a tab, a section's heading and the space above it set the section
apart, and no line divides two sections. A line above some sections, such as
above `Hints` and `Solution`, was rejected, because it marked those sections
as a kind apart from the others.

A line only divides the rows of a table or bounds a region of the screen.
For example, such a region is the top bar, the panel's tabs, the canvas's
bars, a part of the block editor (`docs/spec/ui/editor.md`, Block editor),
or a dialog's footer.

## Screens

Each design on the page `Screens`, and each screenshot, is 1280 × 800, so
a screenshot can be laid beside its design.

| Design                                                         | Screenshot               | Spec (`docs/spec/`) |
| -------------------------------------------------------------- | ------------------------ | ------------------- |
| 1 Problems: one section per plan                               | `problems.png`           | `pages.md`, Pages and routes; Problems page |
| 2 Build: first launch, an empty chart                          | `first-launch.png`       | `pages.md`, Page layout; Problem tab; First launch; `chart.md`, Editing on the chart |
| 4 Build: editing a block, choosing a variable                  | `editor-name.png`        | `editor.md`, Block editor; Name list; Captions |
| 4B Build: where a value is expected                            | `editor-value.png`       | `editor.md`, Value line; Value list |
| 4C Build: typing, and the text becomes blocks                  | `editor-typing.png`      | `editor.md`, Value line; Value list |
| 4D Build: after a number, and a named check                    | `editor-number.png`      | `editor.md`, Value list; Captions; Explanation line |
| 4E Build: after a list, what can be done with it               | `editor-list.png`        | `editor.md`, Value list; `blocks.md`, Value list entries |
| 4F Build: an unnamed check, then And or Or                     | `editor-check.png`       | `chart.md`, Shapes; `editor.md`, Value list; `blocks.md`, Notation |
| 4G Build: set one item of a list                               | `editor-item.png`        | `editor.md`, Value list; Name list; Explanation line |
| 4H Build: typing over a name offers Rename beside New variable |                          | `editor.md`, Name list, Renaming a variable; Explanation line |
| 6 Submit: Wrong Answer, and a way to the cause                 | `wrong.png`              | `run.md`, Submission |
| 7 Submit: Accepted, with what comes next                       | `accepted.png`           | `run.md`, Submission |
| 8 Solution: read-only in the canvas                            | `solution.png`           | `pages.md`, Problem tab |
| 9 Run inside functions: the path bar is the call stack         |                          | `run.md`, Call stack |
| 10 Module page: run one function, keep cases, Test             |                          | `modules.md`, Resolution; Pages; Cases |
| 11 Python tab: a line and its block                            | `python.png`             | `pages.md`, Python tab |
| 12 Python tab: a program that uses a module                    |                          | `pages.md`, Python tab; `emitter.md` |
| 13 Playground: many programs, the last edited first            | `playground.png`         | `pages.md`, Playground page |
| 14 Build: the Input node lists the problem's cases             | `input-menu.png`         | `chart.md`, Input chart nodes |
| 15 Build: the mark on a block with an error                    | `diagnostic.png`         | `chart.md`, Editing on the chart, Diagnostics |
| 15B Build: the message right below the field to change         | `editor-diagnostic.png`  | `editor.md`, Block editor, Diagnostics |
| 17 Playground program: a title, Run, and Export                | `playground-program.png` | `pages.md`, Pages and routes |
| 19 Build: the run bar over the chart's top right               | `build.png`              | `pages.md`, Page layout; Result tab; `run.md`, Run bar |
| 20 Run: the controls over the chart, the step in Result        | `run.png`                | `run.md`, Run bar; Path and marks; Narration; `pages.md`, Result tab |

A design with no screenshot draws a screen that isn't built yet.

## Block editor lines

| Design                                            | Screenshot | Spec (`docs/spec/`) |
| ------------------------------------------------- | ---------- | ------------------- |
| Block editor: a label and its fields on each line | `editor-empty.png`, `editor-led.png`, `editor-loop.png` | `editor.md`, Block editor; Value line, Drafts; `blocks.md`, Editor lines |

## Chart branches

| Design                                                                     | Screenshot  | Spec (`docs/spec/`) |
| -------------------------------------------------------------------------- | ----------- | ------------------- |
| Branches 1 Build: FizzBuzz, an elif chain, each result right below its check | `build.png` | `chart.md`, Shapes; Editing on the chart, Connectors |
| Branches 2 Run: FizzBuzz, the path down the checks                          | `run.png`   | `run.md`, Path and marks |
| Branches 3 Build: leap year, Yes straight down and No to the right          | `branch-and-or.png` | `chart.md`, Shapes, Diamonds; Shapes, Branches |
| Branches 4 Run: leap year 1900, which comparison decided                    | `branch-run-1900.png` | `run.md`, Path and marks |
| Branches 5 Run: leap year 2024, a comparison never checked                  | `branch-run-2024.png` | `run.md`, Path and marks |

## Loops and steps

| Design                                                          | Screenshot | Spec (`docs/spec/`) |
| --------------------------------------------------------------- | ---------- | ------------------- |
| Loops 1 Build: a count loop and the two loop entries in the menu |            | `chart.md`, Shapes, Loops; `editor.md`, Block menu |
| Loops 2 Run: the take of the second pass                        |            | `run.md`, Path and marks; Narration |
| Loops 3 Run: the check that ends the loop                       |            | `run.md`, Path and marks; Narration |
| Loops 4 Run: a comparison of list items, the cards it read      |            | `run.md`, Narration; `views.md`, Highlight |
| Loops 5 Build: the For loop's line, counting and over a list     |            | `editor.md`, Block editor; `blocks.md`, Editor lines |
| Loops 6 Run: FizzBuzz, each No turning down where its columns keep 24 px apart |  | `chart.md`, Shapes, Branches; Edges |

Loops 5 replaces the For loop card of the design on the page
`Block editor lines` once it is built.

## Variables

| Design                                                            | Screenshot           | Spec (`docs/spec/`) |
| ----------------------------------------------------------------- | -------------------- | ------------------- |
| Variables 1 Run: a swap in bubble sort, each variable on one line | `variables.png`      | `pages.md`, Result tab; Values on one line |
| Variables 2 Run: the sieve, a long list cut at the panel edge     | `variables-cut.png`  | `pages.md`, Values on one line |
| Variables 3 Run: the toggle opens nums into one line per item     | `variables-open.png` | `pages.md`, Result tab |
| Variables 8 Only the text lit: a comparison, nums open, the two items it read | `variables-highlight-read.png` | `pages.md`, Result tab; `views.md`, Highlight |
| Variables 9 Only the text lit: a swap, nums open, the two items it wrote | `variables-highlight-write.png` | `pages.md`, Result tab; `views.md`, Highlight |
| Variables 10 Only the text lit: a comparison, nums closed, the row that holds the items it read | `variables-highlight-closed.png` | `pages.md`, Result tab; `views.md`, Highlight |
| Variables 11 Only the text lit: the sieve, a row cut at the panel's edge, an item written inside it | `variables-highlight.png` | `pages.md`, Result tab; `views.md`, Highlight |

## List methods

| Design                                                                    | Screenshot | Spec (`docs/spec/`) |
| ------------------------------------------------------------------------- | ---------- | ------------------- |
| List methods 1 Build: change a list from the block menu, take a value after a list | `block-menu-lists.png` | `editor.md`, Block menu; Value list; `blocks.md`, Methods; Value list entries |
| List methods 2 Build: the method's line, each part a field                | `editor-receiver.png`, `editor-method.png` | `editor.md`, Block editor; Value list, Receivers; Explanation line; `blocks.md`, Editor lines |
| List methods 3 Run: each method on the chart and in the narration         |            | `blocks.md`, Notation, Drawing; `run.md`, Narration; `interpreter.md`, Events |

List methods 2 sets the padding of every field of the lines and the
explanation line's layout for every block, and Block menu 1 sets the
editor's width and leaves every line without a label, so together they
replace those parts of the design on the page `Block editor lines` once
they are built.

## Block menu

| Design                                                                          | Screenshot | Spec (`docs/spec/`) |
| ------------------------------------------------------------------------------- | ---------- | ------------------- |
| Block menu 1 Build: each row is the step as Python writes it, then what it does | `block-menu.png`, `block-menu-program.png` | `editor.md`, Block menu; Block editor; `blocks.md`, Statements; Editor lines |
| Block menu 2 Build: every row, today and proposed                               |            | `editor.md`, Block menu; Value list; Name list; `blocks.md`, Statements; Value list entries |
| Block menu 3 Build: one heading style across the app                            | `build.png`, `run.png`, `variables-open.png`, `accepted.png`, `block-menu.png` | Headings and lines; `pages.md`, Problem tab; Result tab |

Block menu 2 writes a rename's row as the new name beside
`Rename <old> in <n> statements`, so once it is built it takes the place
of the rename's row that design 4H draws.

## Button spacing

| Design                                                                              | Screenshot | Spec (`docs/spec/`) |
| ----------------------------------------------------------------------------------- | ---------- | ------------------- |
| Buttons 2: the top bar's buttons, 12 px apart                                       |            | `pages.md`, Buttons; Page layout |
| Buttons 4: the block editor's Duplicate and Delete, 12 px apart                     |            | `pages.md`, Buttons; `editor.md`, Block editor |
| Buttons 6: the zoom buttons, 8 px apart                                             |            | `pages.md`, Buttons; `chart.md`, Zoom and highlight |
| Buttons 8: an accepted submission's buttons, 12 px apart                            |            | `pages.md`, Buttons; `run.md`, Accepted |
| Buttons 10: the Playground list's rows 44 px tall, the Delete buttons 16 px apart   |            | `pages.md`, Buttons; Playground page |
| Buttons 12: Wrong Answer's case buttons, 16 px between lines                        |            | `pages.md`, Buttons; `run.md`, Wrong Answer |
