# Editor

The editor writes a program's blocks: the block menu inserts a statement
block at a connector, and the block editor edits that block's slots in
place. This file states the block menu, the block editor, value lines and
their lists, target slots, the name list, captions, the explanation
line, and the verification.

## Block menu

The block menu lists the block definitions that declare a `category`
(`blocks.md`, The block definition), with a search over each entry's
line, `label`, and `help`.
Restricting the menu per challenge was rejected, because it hides the
language and adds authoring work.

The search reads an entry's line as its row writes it (`blocks.md`,
Editor lines), because a problem's hint names a block by its keyword,
such as `if` in the hints of `fizzbuzz`, and no label or help holds the
keywords `if`, `break`, and `continue` (`blocks.md`, Statements).

The menu highlights one entry at a time, as the value list does (Value
list): hovering an entry highlights it, ↑ and ↓ move the highlight, and
Enter in the search chooses the highlighted entry. While a word is typed,
the first entry that isn't disabled is highlighted, and the highlighted
entry shows `Enter`, because Enter then chooses an entry that the learner
didn't point at. The value list's highlight shows `Enter` by the same
rule.

Hovering an entry with a mouse, or a long press on it (`pages.md`,
Touch), shows its help beside the menu. Lifting the finger after a long
press inserts nothing. Showing the help under every entry was rejected,
because it makes the menu about twice as long.

A search that finds no entry reads `menu.empty`.

A click or a tap outside the block menu closes the menu. A drag outside
the menu leaves it open, as for the block editor (Block editor).

A statement block definition has `shape: "stmt"` or declares
`statement` (`blocks.md`, Methods).

The menu groups the statements by their category, in this order:
`Output`, `Variables`, `Conditions`, `Loops`, `Lists`, `Your functions`.
The groups are the topics of the study plans, in the order that the
plans teach them (`challenges.md`, Values-and-decisions plan; Loops
plan; Lists plan), so a learner finds a step under the topic of the
problem that asks for it. Grouping by the kind of block, such as
`Basic` and `Control`, was rejected, because a learner who has never
programmed doesn't know which kind a step is.

Each group keeps a fixed order:

- `Variables`: `assign`, then `swap`
- `Loops`: `each`'s two entries, `while`, `break`, then `continue`
- `Lists`: `append`, `insert`, `pop`, then `sort`
- `Your functions`: `return`, then the program's own functions as calls,
  then `New function…`, then `Modules ▸`

An entry reads as the line of the block that it inserts (`blocks.md`,
Editor lines), with every empty slot written as its hint and an empty
optional parameter left out, as Python writes the call without it. On
the entry's right, in smaller type, stands its label: the block
definition's label, or the label of the entry of its `menu`
(`blocks.md`, Statements). For example: `print(values)` beside
`Print values to Output`, `while condition` beside
`Repeat while a condition is true`, and `list.pop()` beside
`Remove an item`. An entry's label first, with its form after it, was
rejected, because a learner looks for the step that a problem names by
its keyword, such as a while block, and `If` and `While loop` then both
wrote `condition` after their label.

An entry of the program's own function reads as its call alone, each
parameter written as its hint, as the value list's `Your functions`
writes it (Value list). For example: `greet(name)`.

An entry of a statement that declares no line reads as its notation
(`blocks.md`, Statements). For example: `break`.

`New function…` and `Modules ▸` read as their names alone, because
neither inserts a block: `New function…` prompts for a name, creates the
function, and inserts a call to it, and `Modules ▸` opens one group per
module (`modules.md`, Resolution).

In the block menu and the value list, a hint stands in a box of the
muted color (`bg-muted`, rounded, `px-1`), so a part to fill reads
neither as a group's heading nor as a label, which are gray as well.
Gray text alone was rejected, because a hint then looked like a heading.

The menu lists a block definition whose `requires` the connector doesn't
meet as disabled, with the reason (`menu.requires.loop`,
`menu.requires.function`) in place of its label, and draws the entry at
half opacity (`opacity-50`), as the application draws every disabled
control. The menu disables the entry rather than hiding it, because a
disabled entry says that the block definition exists and where it
applies. A disabled entry in gray text was rejected, because a hint is
gray too.

The block menu is 32 rem wide (`w-lg`), as the block editor is (Block
editor): the narrowest of Tailwind's container widths that holds its
widest entry, `insert`'s with its boxes and `Enter`, beside a scrollbar.

The modules sit behind one `Modules ▸` entry so that they don't overfill a
trainee's menu.

A module's group shows the module's name or title and lists the module's
functions as calls.

Learner modules come before built-in ones.

Choosing an entry inserts its block and opens the block editor on it. A
slot of the block that holds an operation holds the text that a choice of
that operation writes (Value list, Choosing). For example: a call of a
function holds `greet()`.

Expression block definitions aren't in this menu: value lines offer them
(Value list).

The block menu's and the value list's `Your functions` list only the
program's functions that a call can name. They leave out a function
whose name a diagnostic refuses, because its entry would insert a call
that validation refuses, or a call of the builtin. For example: a
function named `for` or `abs`.

The function's editor shows the diagnostic's message, which says why
(`chart.md`, Editing on the chart, Diagnostics).

## Block editor

The block editor is a popover on the right of the selected block's chart
node, within the canvas, so the panel stays readable while a block is
edited.

Three other placements were rejected:

- against the viewport, because the editor would flip over the panel and
  hide the problem's description that the learner builds from
- below or above the chart node, because the editor would cover the chart
  nodes that the learner builds from
- inside the chart node, because the chart is fitted to its width, a
  diamond has little room, and a value being built needs space at full
  size

Where the canvas lacks room on the chart node's right, the canvas scrolls
the chart left by the width that is missing while the editor is open.
Where the chart node and the editor together are wider than the canvas,
the canvas scrolls the chart only until the chart node's left edge is
within the canvas, and the editor covers the chart node's right part, or
all of it on a canvas narrower than 32 rem and its margins. The editor's
lines write the whole statement, so no text of the chart node is lost.
Scrolling the chart node's left part out of the canvas was
rejected, because the chart node then no longer shows which block is
edited.

The editor moves down or up only as far as it must to stay within the
canvas. Scrolling the chart up to make room for the editor below the
chart node was rejected. The editor can fill most of the canvas's
height, so the canvas would scroll for nearly every chart node. The
scroll would hide the statements above the one being built.

The editor stays within the canvas while the chart scrolls under it,
even after its chart node has left the canvas. Following the chart node
out of the canvas was rejected, because the editor would then cover the
top bar.

The editor stays below the run bar (`run.md`, Run bar), and the room for
its height starts there. Reaching higher was rejected, because the
editor would then cover the run bar.

The canvas draws the editor at 100 % whatever the chart's zoom.

The editor is 32 rem wide (`w-lg`), the narrowest of Tailwind's
container widths that holds the widest row of its value list,
`random.randint(value, value)` with its boxes and `Enter`, beside a
scrollbar (Value list). That width also holds the longest line of any
block with every hint showing, `insert`'s, so a hint never breaks a
line. A width in px was rejected, because the editor's text, fields, and
padding are sized in rem, and a px width would break the line again when
a learner enlarges the browser's font size.

On a canvas narrower than 32 rem and its margins, the editor is as wide
as the canvas less its margins.

While a value list is shown (Value list), the editor and its parts keep
fixed heights:

- The editor is 480 px high, or as high as the canvas less its margins
  when the canvas is lower.
- The explanation line is four lines high: one for the name of what it
  explains and three for the longest help (Explanation line).
- The value list takes the height that the editor's other parts leave,
  and it scrolls within that height.

The heights are fixed so that the editor, placed by its height, moves
neither when typing shortens the list nor when the highlight changes
the explanation line.

The value list scrolls a highlighted row into sight only when no part of
that row is in sight, so no row moves under the pointer.

In a canvas lower than the editor's other parts and a few rows, the
editor scrolls within its height.

From top to bottom, the editor holds:

- the caption line (Captions), with `Duplicate` and `Delete` as icon
  buttons after its field, and `Open <name>` when the block calls a
  function or constructs a class
- the block's lines, with their slots editable in place and the messages
  of the block's diagnostics below them (Diagnostics)
- the value list of the focused slot (Value list)
- the explanation line (Explanation line)

A separator divides each of the caption line, the block's lines, and
that list from the next.

`Open <name>` shows the called function's chart or the constructed class's
attribute table
(`chart.md`, Charts and the path bar). For a module's function or class,
it opens the module's Module page (`modules.md`, Operations).

The caption line is `editor.caption.label` followed by the caption
field, because the caption holds the learner's own words, which say
nothing of what the field is for. Each line that the block definition
declares (`blocks.md`, Editor lines) is its notation alone, with its
slots editable in place, so it reads as the block menu's row that
inserted the block (Block menu).

Two alternatives were rejected:

- one field for the whole statement, because the block's own words would
  look editable
- a label above each field, because the line would no longer read as the
  statement

A line's notation has its slots editable in place, each as its role
chooses:

- `expr`, `exprs`, and a `target` that declares no `names`: a value line
  (Value line; Targets)
- a `target` that declares `names`, such as a loop's variable: its
  variable, drawn as text, because the application names it
  (`language.md`, Edits, Loop variables)
- `body`: not shown

A loop's variable in a value line, which the learner names, was
rejected, because a learner who has never programmed doesn't know which
name to give it.

For example: a loop's line reads `for i in range(1, n + 1)`, and its
values are edited in place.

A line longer than the editor breaks between two of its parts, never
inside a field. For example: `remainders.insert(0, number % base)` puts
its value on a second line.

An optional `expr` slot's value line is drawn whether the slot holds a
value or not, and the slot holds no value while the line has no text. An
`exprs` slot's value line holds its values separated by commas, and the
slot holds no item while the line has no text. A method's optional
parameter has a field in the same way, and the call passes no argument
while the field has no text. For example: `stack.pop(optional)`.

A field is a place in the editor where the learner types: a field of the
lines, or the caption field. Each value line of the block's lines is one
field of the lines.

Every field is drawn as the application's input (`Input`), and only the
field that has the keyboard draws the selection color's border and ring.

A field of the lines is at least as wide as its text, or as its hint
while it has no text, with 0.5 rem (`px-2`) inside its border on each
side, as a row of the value list has. The `Input`'s own 0.625 rem, with
room for one more character, was rejected, because the space inside each
field then outweighed the space between the line's parts, and the line
no longer read as one statement, while the caret needs no room of its
own.

A loop's editor edits the values of a loop over values, or the condition
of a `while`. A loop's check and take (`chart.md`, Shapes, Loops) change
with what the editor sets.

Clicking a slot drawn on the chart node opens the editor on that slot.
When the editor opens, a field takes the keyboard:

- on a slot clicked on the chart node: that slot's field
- on a block that the block menu has just inserted: its first field that
  holds a draft, or its first field when none does, with the caret where
  a choice would put it (Value list, Choosing)
- otherwise: the first field that holds a draft

Opening an inserted block on its first field was rejected, because a new
counting loop would then open on its values with the caret before
`range()`, outside the parentheses where its stop goes.

When no field takes it, the editor itself takes it: the popup, outside
every field and control.

The lines write the statement as it stands after each edit, so an edit
can change them while the editor is open (`blocks.md`, Methods). When an
edit, an undo, or a redo removes the field that has the keyboard, the
editor itself takes the keyboard. For example: typing `nums.append(5)`
into a call's line turns the lines into `nums.append(5)`, with one field
for `nums` and one for `5`, and Enter then closes the editor. Keeping
the lines that the editor opened with was rejected, because they would
then need a state beside the program, and an undo that changes the
statement would need a rule of its own.

Tab and Shift+Tab never move the keyboard out of an open editor.

Tab and Shift+Tab move the keyboard to the next and previous field of the
lines.

Tab past the editor's last control, and Shift+Tab before its first, move
the keyboard to the editor itself, and the value list closes. On the
editor itself, Tab moves the keyboard to the editor's first control, and
Shift+Tab to its last.

Moving the keyboard on past the last control, as in any form, was
rejected, because the keyboard would land outside an editor that stays
open, where the learner can't see it.

On the editor itself:

- Enter closes the editor and keeps the selection.
- Esc closes the editor and clears the selection.

While a block's editor is open, Delete and Backspace never remove the
block, wherever the keyboard is. The editor's `Delete` removes it, or
Enter on the editor itself and then Delete (`chart.md`, Editing on the
chart, Selection and keys). Removing the block while the keyboard is
outside the editor's fields, as a click on the chart node followed by
Delete would, was rejected, because a learner can't see whether the chart
or the editor has the keyboard.

An edit applies at once.

A click or a tap outside the editor closes the editor. A drag outside
the editor, by a mouse or by a finger, leaves it open (`chart.md`,
Editing on the chart, Dragging). Closing the editor on a drag was
rejected. A drag scrolls the canvas as a wheel does, and a wheel leaves
the editor open. The editor would then stay or close by how the learner
scrolls.

Esc closes it from anywhere in it, as it closes any dialog, and the
editor itself names Enter and Esc on its explanation line (Explanation
line), so a learner who works by the keyboard alone finds the way out.

The chart node holds no control for the editor: nothing there takes the
keyboard or announces a popup.

For assistive technology, the editor names each field of its lines by
the block definition's label and the slot's name
(`block.<key>.slot.<slot>`, `blocks.md`, Catalog keys), because a line
has no label, and a line can hold two fields. For example: the field
after `←` in an assignment is named
`Store a value in a variable, value`, and a `print`'s field is named
`Print values to Output, values`.

The editor itself takes its explanation line as its accessible
description, so a screen reader reads the ways out when the editor itself
takes the keyboard.

### Diagnostics

The editor shows the message of each diagnostic of its block
(`language.md`, Validation; `pages.md`, Messages), next to the part to
change:

- When a field of the lines has the diagnostic's node, the field is marked
  as an error. The message is right below the field's line.
- When no field has the node, the message is right below the block's last
  line. For example: `E_RETURN_OUTSIDE`.
- A block with no line, such as `break`, shows the message where its lines
  would be.

The icon of the chart node's mark comes before each message (`chart.md`,
Editing on the chart, Diagnostics).

When diagnostics below one line have the same message, the line shows it
once. For example: `total + total` while `total` has no value.

While a marked field has the keyboard, the error mark replaces the focus
mark.

For assistive technology, a marked field's accessible description is its
messages. A screen reader announces a message when the message appears.

These were rejected:

- A message at the editor's top, because it was apart from the field to
  change.
- A draft's message on the explanation line. It was apart from the field,
  and it replaced the help for the highlighted entry.
- A button that gave the variable of `E_DECLARE_FIRST` a default before the
  `if` or the loop. The default hid an `else` that the learner had
  forgotten. A default of `None` made the run stop at a later block.

The editor shows no message for what the learner hasn't finished. A
message there would report an error while the learner still writes the
value. What the learner hasn't finished is:

- a draft, an empty slot included (`language.md`, Expressions, Drafts)
- a field that the learner is filling

The learner is filling a field from the first change to its text until the
keyboard leaves it. The change is typing, composed text included, or a
choice in the value list (Value line, Keys; Value list, Choosing). An undo
or a redo is no such change, because it brings back an earlier value. In a
block that the block menu has just inserted, the learner is also filling
the first field that takes the keyboard. For example: `greet()` lacks its
argument until the learner types it.

Hiding a field's message as soon as the field has the keyboard was
rejected. A click on a wrong value on the chart would then open an editor
that shows no message.

Once `Run` or `Submit` leads to a diagnostic (`run.md`, Run bar, Starting a
run), the learner is filling no field until the next change to a field's
text. Value line, Drafts, states how long a draft's message then stays.

## Value line

A value line is a text field that edits one part of a statement as
text: one of its slots, or the `obj` slot or an argument of the method
whose lines it shows (`blocks.md`, Methods). It writes the part's value
as `unparse` writes it (`emitter.md`, Expressions), and a draft as its
text (`language.md`, Expressions, Drafts). While it has the keyboard, it
keeps the text as the learner typed it, spaces included.

These editors were rejected:

- a chip editor, because it nests a box per operation. A value of three
  operations would be three levels of boxes, whereas a line reads left to
  right.
- a line that edits the value at each key and keeps the keys that are no
  value yet beside it, because every state between two values would need
  rules of its own for drawing, Backspace, the caret, and undo, while a
  text field keeps what was typed. For example: a word being typed, `=`
  before `==`, and a `)` typed too early.

Each change to the text, apart from text still being composed (Keys),
edits the program. The slot takes the value that the text writes, or the
text as a draft when the text writes no value that the slot keeps
(`parser.md`; Targets).

A value line holds one line of text. A line break pasted into it
becomes a space, as in a caption (`language.md`, Captions).

A value's slots are the places in the expressions it holds that hold an
expression: each `expr` slot, and each item of an `exprs` slot.

### Keys

A value line takes the keys of a text field: every key types its
character, and ←, →, Home, End, and a click move the caret, with Shift to
select.

← with the caret at the start of the line's text and no text selected
moves the keyboard to the end of the previous field of the lines. →
with the caret at the end of the line's text and no text selected moves
it to the start of the next field of the lines. They move only with no
text selected,
because ← and → first clear a selection, as in a text field, and Tab
selects a field's text (Selected text).

At the start of the lines' first field and the end of their last, ←
and → do nothing and show nothing, as in a text field.

Backspace and Delete remove the selected text, or else one character,
not a whole name, because a name that the learner typed is corrected by
its letters.

A key that the keyboard table names acts as the table states (`pages.md`,
Keyboard). Any other key with Ctrl or Cmd acts as a text field's. For
example: Ctrl/Cmd+V pastes.

Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo the program, not the text
field, because each change to the text edits the program, so the line's
undo is the program's undo.

A value line takes an input method's composition as a text field does,
so a learner types with a Japanese input method on.

While the input method composes, every key is the composition's, Enter,
Esc, and the arrows included. The composed text edits the program once
the composition ends.

### Selected text

When Tab enters a field that holds a value, or the editor opens on it,
the field's text is selected, except in a block that the block menu has
just inserted (Block editor). The text is selected because a field
reached by Tab already holds a value, which a caret after it would
extend. For example: a field that holds `5` would become `51`.

Every typed character replaces the selected text, as in a text field,
because a field that kept its text for some keys and replaced it for
others would leave the learner to guess which. For example: with `n`
selected, `*` gives `*`, not `n * `.

A field that holds a draft takes the keyboard with the caret at the end
of its text, except in a block that the block menu has just inserted.

### Numbers and texts

The parser reads `-1` as the negation of `1`, as Python does, so
`-3 ** 2` keeps Python's meaning.

A number that Python rejects, such as `07`, or one beyond the int range
or the largest float (`parser.md`, Grammar), is a draft with the
parser's error.

The learner types a text as Python writes it, between `"` or `'`. The
value line writes a text in double quotes, as the emitter does
(`emitter.md`, Literals).

### Words

The word being typed is the name that ends at the caret, outside a text:
a letter or `_` followed by letters, digits, and `_`. It matches a name
one of whose words starts with it, or an entry's keys, because a match
inside a word is never the name meant. For example: `multiply` matches
the entry `Multiply`, and `i` doesn't match `first`.

A word matches these names:

- where a value is expected: the visible variables, the entries offered
  there, and every call. For example: `abs`, `str`.
- after a value: every entry that takes a value

After a value, the word follows a space. For example: `x abs`, with
`Absolute value` chosen, gives `abs(x)` (Value list, Choosing).

While a word is typed, its matches replace the value list's groups.

A name that equals the word comes first among the matches. After a value,
the entries for the value's kind come next, because Enter chooses the
first match. For example: `an` after a comparison is `And`.

A new variable's row comes last among the matches (Name list), rather
than first as the name just typed, because a name that the program
already has is the likelier one meant.

While a word is typed, its first match is highlighted. Enter or a click
chooses the highlighted match, which replaces the word.

The line underlines a word that matches nothing, and the explanation line
names the closest variable or entry (`editor.didYouMean`). For example:
`Did you mean total?`.

The explanation line's `Did you mean` names a variable or an entry only
when it differs from the word by at most one letter in three, or by one
letter on a word of fewer than six letters, because two letters on a
short word reach unrelated names. For example: `totl` and `Not`.

### Drafts

A value line shows a draft's text as typed. Once `Run` or `Submit` leads
to the draft (`run.md`, Run bar, Starting a run), the editor shows the
draft's message (Block editor, Diagnostics). The line underlines the
draft's text from the error's position (`parser.md`, Errors), or all of it
for `E_NOT_TARGET`.

The message and the underline stay until the slot no longer has that draft,
or until the next `Run` or `Submit` leads to another diagnostic. They are
hidden only while the learner is filling the field. They stay while the
editor closes and opens again. Ending them when the editor closes was
rejected. A learner who closes it to read the problem or the
chart would come back to a field that looks fixed.

### Empty slots

A value line with no text shows its slot's hint (`blocks.md`, Notation,
Drawing), or `optional` for an optional slot, whether it has the
keyboard or not. For example: the two fields of an assignment read
`variable` and `value`.

`optional` is the same in every locale, for the reason that a hint is
(`blocks.md`, Notation, Drawing).

Clicking an empty slot's hint (`language.md`, Expressions, Drafts) on a
chart node opens the editor focused on its slot.

A chart node draws nothing for an `exprs` slot with no item, or for an
optional slot with no value.

## Value list

The value list is the list below a value line. It offers the entries that
the learner can choose at the caret, in groups chosen by what is before
the caret.

The value list reads the text before the caret, less the word being typed
(Value line, Words), from the innermost parenthesis or bracket still open
there. While text is selected, it reads the text before the selection
(Value line, Selected text). That text gives one of four places:

- where it is empty or ends with an operator or a `,`: a value is
  expected
- inside a text: the value list holds no row and reads `editor.inText`,
  which says to end the text with its quote, because no entry can be
  chosen inside a text
- where no expression ends at the caret (`parser.md`, Reading before a
  caret): the value list holds no row, because no entry has a value to
  take there. For example: `nums.`.
- anywhere else: after a value

Where a value is expected, the value list holds:

- `Variables`: the variables visible at the block, most recently assigned
  first, each with its kind (`language.md`, Kinds)
- `Values`: the entries of group `values`, which are `Text`, `True`,
  `False`, `None`, `Empty list`, and `Empty dict`
- `Conditions`: `Not`
- `Calculate`: `Random whole number`, then a pair of parentheses labeled
  `editor.parentheses.label`
- `Your functions`: the program's own functions as calls, then
  `Modules ▸`

In `Your functions`, each function is labeled as its call, each
parameter written as its hint (`blocks.md`, Notation, Drawing), and
explained by `editor.ownFunction`. For example: `greet(name)`, `roll()`.

`Modules ▸` opens the same module groups as the block menu's `Modules ▸`
(Block menu).

After a value, the value list holds the entries whose `on` holds the kind
of the expression before the caret (`blocks.md`, Value list entries), in
these groups:

- `Calculate` for a number
- `Conditions` for a true/false value
- `Items` for a list, a dict, or an object
- `Compare` and `Convert` for every kind

The expression before the caret is the expression that ends at the caret
(`parser.md`, Reading before a caret).

After a value of no known kind, the value list holds every entry that
takes a value.

A row of an entry or of the parentheses writes what choosing it writes
(Choosing), with each slot that the choice doesn't fill written as its
hint in its box (Block menu; `blocks.md`, Notation, Drawing), and its
name beside it. These were rejected:

- a row of the name alone, because the name doesn't say what the choice
  writes into the line, while the line and the `Python` tab write that
  form
- a row of the name with the form beside it in smaller type, because the
  learner would then read the form last

For example: after `nums`, `len(nums)` beside `Number of items`; where a
value is expected, `not value` beside `Not`, and `(value)` beside
`Parentheses`.

The groups always come in this order: `Variables`, `Values`,
`Conditions`, `Calculate`, `Items`, `Compare`, `Convert`,
`Your functions`. The value list leaves out a group with no row.

The value list scrolls, and its last row is `Show all`. `Show all` lists
every entry that the learner can choose at the caret, in the order of the
groups:

- where a value is expected: every entry
- after a value: every entry that takes a value

The value list ends with no `Show all` in three cases:

- while a word is typed
- once `Show all` is chosen
- where the value list holds no row

Hovering a row highlights it.

↑ and ↓ move the highlight one row, and from the last row ↓ goes to the
first, and from the first ↑ goes to the last. `Show all` is a row too:
the highlight reaches it, and Enter or a click chooses it.

A value list with no row reads `editor.noItems`, except inside a text
and in a receiver (Receivers).

Each group's name says what the learner does with a value, not the kind
of block. `Combine`, `Other`, `Totals`, `Order`, and `Functions` were
rejected as names, because they mislead or head one or two rows.

`Variables` offers no `v + 1`, because guessing it for an index or a
bound would tie the value list to two block definitions (`blocks.md`, The
block definition).

### Choosing

An entry chosen after a value takes that value into its first slot:

- An operator stands between the value before the caret and the next one.
  It binds by the precedence of `emitter.md` within the innermost
  parenthesis or bracket still open. An operator is an entry whose block
  definition has a precedence.
- An entry whose first slot binds as an atom (`blocks.md`, Notation)
  takes the value just before the caret, as Python binds it. For example:
  `Item at a position` after `i + nums` makes `i + nums[]`.
- Any other entry takes the expression before the caret whose kind chose
  the value list, because the value list offered the entry for that
  expression. For example: `i < n` followed by `As text` gives
  `str(i < n)`, and applying `As text` to `n` alone would fail when run.

The learner builds a value left to right, as it is typed and read,
because choosing `abs` first would make the learner build the value again
inside it.

A choice writes the entry, as `unparse` writes it, in place of the
value it takes or of the word being typed. The value it takes goes into
the entry's first slot, and each slot that the choice doesn't fill holds
nothing. A separator that only such slots follow is left out. The caret
goes where the first slot that the choice doesn't fill is, or after the
text when there is none. For example:

- `len(nums)` after `nums`, the caret after it
- `total + ` after `total`
- `nums[]` after `nums`, the caret inside the brackets
- `random.randint()`, the caret inside the parentheses, where a value is
  expected
- `""`, the caret between the quotes, for `Text`
- `()`, the caret inside, for the parentheses

While text is selected, a choice writes the entry in place of the
selection.

A learner switches an operator by typing its keys, not by clicking it,
because a click in a text field places the caret.

### Receivers

A receiver is a slot that declares `kind`: a method's `obj`
(`blocks.md`, Slots). The value list of its value line holds:

- where the line's text is only the word being typed, or nothing: only
  `Variables`, the visible variables of that kind, most recently
  assigned first, then those of no kind, each with its kind
- anywhere else: a value line's value list (Value list)

For example: the list of an `insert` offers `evens` and `nums`, then a
parameter, and after `rows[` it offers what any value line offers where
a value is expected.

Offering every value where the line's text is only a word was rejected,
because the receiver is a variable far more often than anything else,
and a value of another kind, such as `True`, can't take the method.

A receiver's value list of `Variables` ends with no `Show all`, because
every row that it could hold is in it.

Where no visible variable has that kind or no kind, that value list
holds no row and reads `editor.noList`, which says to store a list in a
variable first. For example:
`No variable holds a list here yet. Store a list in one first, such as evens ← [].`

In a receiver's line, Enter or a click that chooses a variable and leaves
that variable alone in the line moves the keyboard to the next field, as
a choice that leaves a target does in a target's line (Targets), so
`evens`, Enter, and the value are typed in turn. A variable chosen inside
the receiver, such as `i` after `rows[`, keeps the keyboard in the line,
because the receiver isn't written yet.

## Targets

A `target` slot that declares no `names` (Block editor) is a value line
whose text writes a target (`language.md`, Statements, Targets). Text
that writes anything else stays a draft, which `validate()` reports as
`E_NOT_TARGET` (`language.md`, Expressions, Drafts). The line's value
list leaves out the rows whose choice would write no target.

The learner types an item as Python writes it, of a variable of any kind,
a parameter included. For example: `nums[j]`, `heap[i]`.

A list of names that offered an item form of each variable was rejected,
because it would repeat what a value line does after a value, and it
would offer the form only for a variable whose kind is known, so a
parameter would never get one.

The value list of a target's line holds:

- where the line's text is only the word being typed, or nothing, in a
  slot with `binds` set (`blocks.md`, The block definition): the name
  list (Name list)
- where the line's text is only the word being typed, or nothing, in a
  slot without `binds`: the variables visible at the block
- after the target's variable: the entries that keep a target. For
  example: `Item at a position`.
- inside the target's slots: a value line's value list, without
  `This problem`

A new variable's row writes the word typed exactly.

A target's value list, where the line's text is only the word being
typed, or nothing, ends with no `Show all`, because every name it could
list is in it.

In a target's line, Enter or a click that chooses a row and leaves a
target in the line moves the keyboard to the next field, or to the editor
itself after the last field (Block editor). So `total`,
Enter, and the value are typed in turn. Staying in the line was rejected,
because a target is a name far more often than an item, and a second
Enter there would close the editor before its value.

## Name list

The name list is what a binding target's line offers where the line's
text is only the word being typed, or nothing (Targets). It holds:

- in `main`: the names of the `expect.variables` of the challenge's first
  test, in that order, under `This problem`, then main's other variables
  under `Variables`, which are the inputs and the names assigned in
  `main`, in program order
- in a function: the function's parameters and the names assigned in its
  body, under `Variables`

The name list leaves out the loops' variables, because no other variable
may take their names (`language.md`, Scope, Names a definition can't
take).

The name list leaves out the names that only the block being edited
assigns, because its target's line holds the name being typed, which
would otherwise list itself as a variable the program already has.

The name list offers the expected names first, because a verdict compares
`expect.variables` by name, and a learner who names `total` differently
would otherwise fail without a visible reason.

Fixed common names were rejected, because they would be read before the
names the problem needs. For example: `i`, `count`, `found`.

Each name shows its kind (`language.md`, Kinds).

The name list keeps the names that the word typed matches, as a value
line matches a name (Value line, Words). It also offers a typed name that
it doesn't hold and that `language.md`, Identifiers, allows: a new
variable's row, which writes the name beside `New variable`, as the row
of a name that it holds writes the name beside its kind. The name stands
first, because it is what the row writes into the line. For example:
`to` beside `New variable`.

### Renaming a variable

When the learner types a name over the variable that the target names,
and another statement of the routine reads or assigns that variable, the
name list offers a rename's row after the rows that change the target
alone. The row writes the new name beside
`Rename <old> in <n> statements`, where `<n>` counts the statements that
the rename changes, this one included. For example: typing `s` over
`total` in `total ← 0` on `sum-to-n` offers `s` beside `New variable`
and `s` beside `Rename total in 2 statements`.

Choosing a rename's row renames the variable (`language.md`, Edits,
Renaming), as one undoable edit.

Choosing any other row changes the target alone, so the assignment then
stores into another variable.

The name list leaves the row out when `language.md`, Edits, Renaming,
doesn't allow the rename, such as for an input or a new name that the
rename refuses.

The rename is offered where the learner types over a name, because a
learner who changes one assignment leaves the variable's other uses
reading a variable with no value. A separate `Rename <name>…` command was
rejected, because a learner who doesn't find it still types over the name
and changes one assignment.

## Captions

Every statement block may carry a caption in the learner's own words
(`language.md`, Captions), because a condition written in symbols doesn't
say what it is for, and a caption in the learner's words does.

The learner types the caption in the editor's caption field
(`editor.caption.label`). The field's hint reads `optional`
(`editor.caption.hint`).

The application never translates the caption and never asks for it.

A chart node whose block has a caption shows the caption alone, in place
of its notation or its condition. While the block holds a draft, the
chart node shows its notation instead, with each draft's text or each
empty slot's hint.

A loop over values with a caption shows it on its check, and its take
keeps its text.

Hovering a chart node whose block has a caption shows the text that the
caption replaces: its notation, its condition, or, for a loop over
values, its check's text.

The `Python` tab writes the caption as a comment above the statement
(`emitter.md`). A `comment` block definition was rejected, because it
would draw Python's `#` on the chart.

## Explanation line

The explanation line at the foot of the editor explains what the value
list highlights or the caret is in:

| What it explains | What the line shows |
| --- | --- |
| an entry | its name and its help (`blocks.md`, Catalog keys), followed, when it has keys (`typed`), by how to type them (`editor.typeKeys`: `Type %.`) |
| the parentheses | their label with `editor.parentheses.help`, and how to type them |
| an input of the problem | its kind (`editor.explain.input`) |
| a parameter | `editor.explain.parameter` |
| a name set nowhere yet | that choosing it makes a new variable that gets its value there (`editor.explain.newVariable`) |
| a rename's row | that it renames `<old>` to `<new>` wherever the routine uses it, with the other statements that it changes |
| any other variable | its name with its kind and the statement that first gives it a value (`A number variable. It first gets a value in: i ← 1.`, `editor.explain.variablePlain` when it has no kind) |
| inside an operation's slot, read from the text before the caret as the value list reads it (Value list) | the operation's name (the entry offered after the kind of the value in its first slot, `Join with another list` for `+` after a list) and its notation with every slot as the text in it, parenthesized as the chart parenthesizes it, a slot with no text as its hint (`blocks.md`, Notation, Drawing), and the slot the caret is in underlined (`dp[value]`, its `value` underlined) |
| a word that matches nothing | the closest name (Value line), or `editor.nothingLike` when none is close |
| the editor itself (Block editor) | that Enter closes the editor and keeps the selection, that Esc closes it and clears the selection, and that the editor's `Delete`, or Enter and then Delete, removes the block (`editor.explain.editor`) |
| anything else | the block definition's help (`block.<key>.help`) |

The line writes the name of what it explains, such as an entry's name,
on a line of its own above the rest. Writing the name beside the rest was
rejected, because a long name left the help a narrow column beside it.

Where several rows apply, the line shows the first of these, in this
order:

- a word that matches nothing
- what the value list highlights, other than `Show all`, whose name says
  what it does
- the operation one of whose slots holds the caret
- the editor itself
- the block definition's help

## Verification

The tests of `src/ui/editor` cover:

- the block menu's entries, order, disabled entries, search, and the
  functions offered
- a value line's text, drafts, keys, choosing, moving, and value list
- what a target's line takes and lists
- the name list
- which diagnostics the editor shows, and at which line
- the explanation line
