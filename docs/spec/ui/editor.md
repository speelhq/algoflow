# Editor

The editor writes a program's blocks. The block menu inserts a statement
block at a connector, and the block editor edits that block's slots in
place. This file states:

- the block menu and the block editor
- value lines and the value list below them
- target slots and the name list
- captions
- the explanation line

## Block menu

The block menu lists the block definitions that declare a `category`
(`blocks.md`, The block definition). It has a search over each entry's
line, `label`, and `help`. Restricting the menu per challenge was
rejected, because it hides the language and adds authoring work.

The search reads an entry's line as its row writes it (`blocks.md`,
Editor lines), because a problem's hint names a block by its keyword. No
label or help has the keywords `if`, `break`, and `continue` (`blocks.md`,
Statements). For example: the hints of `fizzbuzz` name `if`.

The menu highlights one entry at a time, as the value list does (Value
list):

- Hovering an entry highlights it.
- ↑ and ↓ move the highlight.
- Enter in the search chooses the highlighted entry.

While a word is typed, the first entry that isn't disabled is highlighted.
The highlighted entry then shows `Enter`, because Enter chooses an entry
that the learner didn't point at. The value list's highlight shows `Enter`
by the same rule.

Hovering an entry with a mouse, or a long press on it (`pages.md`,
Touch), shows its help beside the menu. Lifting the finger after a long
press inserts nothing. Showing the help under every entry was rejected,
because it makes the menu about twice as long.

A click or a tap outside the block menu closes the menu. A drag outside
the menu leaves it open, as for the block editor (Block editor).

The block menu is wide enough for its widest entry.

A search that finds no entry shows `menu.empty`.

The menu groups the statements by their category, in this order: `Output`,
`Variables`, `Conditions`, `Loops`, `Lists`, `Your functions`. The groups
are the topics of the study plans, in the plans' order (`challenges.md`,
Values-and-decisions plan; Loops plan; Lists plan). A learner therefore
finds a step under the topic of the problem that asks for it. Grouping by
the kind of block, such as `Basic` and `Control`, was rejected, because a
beginner doesn't know which kind a step is.

Each group keeps a fixed order:

- `Variables`: `assign`, then `swap`
- `Loops`: `each`'s two entries, `while`, `break`, then `continue`
- `Lists`: `append`, `insert`, `pop`, then `sort`
- `Your functions`: `return`, then the program's own functions as calls,
  then `New function…`, then `Modules ▸`

An entry reads as the line of the block that it inserts (`blocks.md`,
Editor lines), with every empty slot written as its hint. It leaves out an
empty optional parameter, as Python writes the call without it. On the
entry's right is the label of the block definition, or of the entry of its
`menu` (`blocks.md`, Statements). For example:

- `print(values)` beside `Print values to Output`
- `while condition` beside `Repeat while a condition is true`
- `list.pop()` beside `Remove an item`

A label before the form was rejected. A problem names a step by its
keyword, such as a while block, and the learner looks for that word. `If`
and `While loop` also both had `condition` after their label.

An entry of the program's own function reads as its call alone. It writes
each parameter as its hint, as the value list's `Your functions` does
(Value list). For example: `greet(name)`.

An entry of a statement that declares no line reads as its notation
(`blocks.md`, Statements). For example: `break`.

`New function…` and `Modules ▸` read as their names alone, because
neither inserts a block:

- `New function…` prompts for a name, creates the function, and inserts a
  call to it.
- `Modules ▸` opens one group per module (`modules.md`, Resolution).

The menu shows a block definition as disabled when the connector doesn't
meet its `requires`. The reason (`menu.requires.loop`,
`menu.requires.function`) is then in place of its label. The menu doesn't
hide the entry, because a disabled entry says that the block definition
exists and where it applies.

The modules are behind one `Modules ▸` entry, so that they don't overfill
a trainee's menu.

A module's group shows the module's name or title, and lists the module's
functions as calls. Learner modules come before built-in ones.

Choosing an entry inserts its block and opens the block editor on it. When
a slot of the block has an operation, the slot has the text that a choice
of that operation writes (Value list, Choosing). For example: a call of a
function has `greet()`.

Only value lines offer an expression without a `category` (Value list).

`Your functions`, in the block menu and in the value list, lists only the
functions of the program that a call can name. It leaves out a function
whose name a diagnostic refuses. Its entry would insert a call that
validation refuses, or a call of the builtin. For example: a function
named `for` or `abs`.

The function's editor shows the diagnostic's message, which says why
(`chart.md`, Editing on the chart, Diagnostics).

## Block editor

The block editor is a popover on the right of the selected block's chart
node, within the canvas. The panel therefore stays readable while a block
is edited. These places were rejected:

- Against the viewport, because the editor would flip over the panel. It
  would then hide the problem's description that the learner builds from.
- Below or above the chart node, because the editor would cover the chart
  nodes that the learner builds from.
- Inside the chart node, because a diamond has little room, and a value
  being built needs space at full size.

Where the editor doesn't fit on the chart node's right, the canvas scrolls
the chart left by the missing width while the editor is open. When
the chart node and the editor don't fit side by side, the chart scrolls no
further than the chart node's left edge. The editor then covers the chart
node's right part, or all of it on a canvas no wider than the editor. No
text of the chart node is lost, because the editor's lines write the whole
statement. Scrolling the chart node's left part out of the canvas was
rejected, because the chart node would no longer show which block is
edited.

The editor moves down or up only as far as it must to stay within the
canvas. Scrolling the chart up to make room for the editor below the chart
node was rejected. The editor can fill most of the canvas's height, so the
canvas would scroll for nearly every chart node. The scroll would also
hide the statements above the one being built.

The editor stays within the canvas while the chart scrolls under it, even
after its chart node has left the canvas. Following the chart node out of
the canvas was rejected, because the editor would then cover the top bar.

The editor stays below the run bar (`run.md`, Run bar), and the room for
its height starts there. Reaching higher was rejected, because the editor
would then cover the run bar.

The canvas draws the editor at 100 % whatever the chart's zoom.

The editor is wide enough for the widest row of its value list (Value
list) and for the longest line of any block with every hint showing. A
hint therefore never breaks a line. On a canvas narrower than the editor,
the editor fills the canvas's width.

While a value list is shown (Value list), the editor and its parts keep
fixed heights:

- The editor has one height, or the height of its room when the room is
  lower.
- The explanation line has room for the name of what it explains and for
  the longest help (Explanation line).
- The value list has the height that the editor's other parts leave, and
  it scrolls within that height.

The editor's position depends on its height. With fixed heights, the
editor doesn't move when typing shortens the list, or when the highlight
changes the explanation line.

The value list scrolls to a highlighted row only when no part of the row
is in sight, so no row moves under the pointer.

In a canvas lower than the editor's other parts and a few rows, the editor
scrolls within its height.

The editor has these parts, from top to bottom:

- the caption line (Captions). After its field come `Duplicate` and
  `Delete` as icon buttons, and `Open <name>` when the block calls a
  function or constructs a class.
- the block's lines, with their slots editable in place, and the messages
  of the block's diagnostics (Diagnostics)
- the value list of the focused slot (Value list)
- the explanation line (Explanation line)

`Open <name>` shows the called function's chart or the constructed class's
attribute table (`chart.md`, Charts and the path bar). For a module's
function or class, it opens the module's Module page (`modules.md`,
Operations).

The caption line is `editor.caption.label` followed by the caption field.
The field needs the label, because the learner's own words in it don't say
what the field is for.

Each line that the block definition declares (`blocks.md`, Editor lines)
is its notation alone. It therefore reads as the block menu's row that
inserted the block (Block menu). These were rejected:

- One field for the whole statement, because the block's own words would
  look editable.
- A label above each field, because the line would no longer read as the
  statement.

A slot's role chooses how the line edits the slot in place:

- `expr`, `exprs`, and a `target` that declares no `names`: a value line
  (Value line; Targets)
- a `target` that declares `names`, such as a loop's variable: its
  variable as text, because the application names it (`language.md`,
  Edits, Loop variables)
- `body`: not shown

A value line for a loop's variable was rejected, because a learner who has
never programmed doesn't know which name to give it.

For example: a loop's line reads `for i in range(1, n + 1)`, and its
values are edited in place.

A line longer than the editor breaks between two of its parts, never
inside a field. For example: `remainders.insert(0, number % base)` puts
its value on a second line.

A line has a field for these parts even when they have no value:

- An optional `expr` slot has no value while its field has no text.
- An `exprs` slot's field has its values separated by commas. The slot has
  no item while the field has no text.
- A call passes no argument for a method's optional parameter while its
  field has no text. For example: `stack.pop(optional)`.

A field is a place in the editor where the learner types: a field of the
lines, or the caption field. Each value line of the block's lines is one
field of the lines.

Every field is the application's input (`Input`). Only the field that has
the keyboard is marked as focused.

A field of the lines is at least as wide as its text, or as its hint while
it has no text.

A loop's editor edits the values of a loop over values, or the condition
of a `while`. A loop's check and take (`chart.md`, Shapes, Loops) change
with what the editor sets.

Clicking a slot drawn on the chart node opens the editor on that slot.
When the editor opens, a field takes the keyboard:

- on a slot clicked on the chart node: that slot's field
- on a block that the block menu has just inserted: its first field with a
  draft, or its first field when none has one. The caret is where a choice
  would put it (Value list, Choosing).
- otherwise: the first field with a draft

Always opening an inserted block on its first field was rejected. A new
counting loop would then open on its values with the caret before
`range()`, not inside the parentheses where its stop goes.

When no field takes the keyboard, the editor itself takes it. The editor
itself is the popup, outside every field and control.

The lines write the statement as it is after each edit, so an edit can
change them while the editor is open (`blocks.md`, Methods). When an edit,
an undo, or a redo removes the field that has the keyboard, the editor
itself takes the keyboard. For example: typing `nums.append(5)` into a
call's line turns the lines into `nums.append(5)`, with one field for
`nums` and one for `5`. Enter then closes the editor. Keeping the lines
that the editor opened with was rejected. They would need a state beside
the program, and an undo that changes the statement would need a rule of
its own.

Tab and Shift+Tab never move the keyboard out of an open editor:

- In the lines, they move the keyboard to the next and the previous field.
- Tab on the editor's last control, and Shift+Tab on its first, move the
  keyboard to the editor itself. The value list then closes.
- On the editor itself, Tab moves the keyboard to the editor's first
  control, and Shift+Tab to its last.

Moving the keyboard out after the last control, as in any form, was
rejected. The keyboard would then be outside an editor that stays open,
where the learner can't see it.

On the editor itself:

- Enter closes the editor and keeps the selection.
- Esc closes the editor and clears the selection.

While a block's editor is open, Delete and Backspace never remove the
block, wherever the keyboard is. The editor's `Delete` removes it.
Pressing Enter on the editor itself and then Delete also removes it
(`chart.md`, Editing on the chart, Selection and keys). Removing the block
while the keyboard is outside the editor's fields, as after a click on the
chart node, was rejected. A learner can't see whether the chart or the
editor has the keyboard.

An edit applies at once.

A click or a tap outside the editor closes the editor. A drag outside the
editor, by a mouse or by a finger, leaves it open (`chart.md`, Editing on
the chart, Dragging). Closing the editor on a drag was rejected. A drag
scrolls the canvas as a wheel does, and a wheel leaves the editor open.
The editor would then stay or close by how the learner scrolls.

Esc closes the editor from anywhere in it, as it closes any dialog.

The chart node holds no control for the editor: nothing there takes the
keyboard or announces a popup.

For assistive technology, the editor names each field of its lines by
the block definition's label and the slot's name
(`block.<key>.slot.<slot>`, `blocks.md`, Catalog keys). A line has no
label, and it can have two fields. For example: the field after `←` in an
assignment is named `Store a value in a variable, value`. A `print`'s
field is named `Print values to Output, values`.

The explanation line is the accessible description of the editor itself.
When the editor itself takes the keyboard, a screen reader then reads that
Enter and Esc close the editor (Explanation line).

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

A value line is a text field that edits one part of a statement as text.
The part is a slot, or the `obj` slot or an argument of the method whose
lines the statement shows (`blocks.md`, Methods). The value line writes
the part's value as `unparse` writes it (`emitter.md`, Expressions), and a
draft as its text (`language.md`, Expressions, Drafts). While it has the
keyboard, it keeps the text as the learner typed it, spaces included.

These editors were rejected:

- A chip editor, because it draws a box inside a box for each operation. A
  value of three operations would be three levels of boxes, and a line
  reads left to right.
- A line that edits the value at each key, and keeps beside it the keys
  that are no value yet. Every state between two values would need its own
  rules for drawing, Backspace, the caret, and undo. For example: a word
  being typed, `=` before `==`, and a `)` typed too early. A text field
  just keeps what was typed.

Each change to the text, apart from text still being composed (Keys),
edits the program. The slot takes the value that the text writes. When the
text writes no value that the slot can have, the slot takes the text as a
draft (Targets; `parser.md`).

A value line has one line of text. A line break pasted into it becomes a
space, as in a caption (`language.md`, Captions).

A value's slots are the places in its expressions that contain an
expression: each `expr` slot, and each item of an `exprs` slot.

### Keys

A value line takes the keys of a text field. Every key types its
character. ←, →, Home, End, and a click move the caret, and they select
with Shift.

← and → also move the keyboard between the fields of the lines, when no
text is selected:

- ← at the start of a field's text moves the keyboard to the end of the
  previous field.
- → at the end of a field's text moves the keyboard to the start of the
  next field.

With text selected, ← and → first clear the selection, as in a text field.
Tab selects a field's text (Selected text).

At the start of the lines' first field and the end of their last, ← and →
do nothing and show nothing, as in a text field.

Backspace and Delete remove the selected text, or else one character. They
don't remove a whole name, because a learner corrects a typed name by its
letters.

A key that the keyboard table names acts as the table states (`pages.md`,
Keyboard). Any other key with Ctrl or Cmd acts as a text field's. For
example: Ctrl/Cmd+V pastes.

Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo the program, not the text
field, because each change to the text edits the program.

A value line takes an input method's composition as a text field does, so
a learner can type with a Japanese input method on.

While the input method composes, every key is the composition's, Enter,
Esc, and the arrows included. The composed text edits the program once
the composition ends.

### Selected text

When Tab enters a field with a value, or the editor opens on it, the
field's text is selected. A block that the block menu has just inserted is
the exception (Block editor). With the caret after the text, typing would
extend the value. For example: a field with `5` would become `51`.

Every typed character replaces the selected text, as in a text field. If
some keys kept the text, the learner would have to guess which. For
example: with `n` selected, `*` gives `*`, not `n * `.

When a field with a draft takes the keyboard, the caret is at the end of
its text. A block that the block menu has just inserted is the exception
again.

### Numbers and texts

The parser reads `-1` as the negation of `1`, as Python does, so
`-3 ** 2` keeps Python's meaning.

A number that Python rejects, such as `07`, is a draft with the parser's
error. So is a number beyond the int range or the largest float
(`parser.md`, Grammar).

The learner types a text as Python writes it, between `"` or `'`. The
value line writes a text in double quotes, as the emitter does
(`emitter.md`, Literals).

### Words

The word being typed is the name that ends at the caret, outside a text:
a letter or `_` followed by letters, digits, and `_`. It matches an
entry's keys, or a name when one of the name's words starts with it. A
match inside a word is never the name meant. For example: `multiply`
matches the entry `Multiply`, and `i` doesn't match `first`.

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

A new variable's row comes last among the matches (Name list), although it
is the name just typed. The learner more likely means a name that the
program already has.

While a word is typed, its first match is highlighted. Enter or a click
chooses the highlighted match, which replaces the word.

The line underlines a word that matches nothing. The explanation line then
names the closest variable or entry (`editor.didYouMean`). For example:
`Did you mean total?`. It names only one that differs from the word by at
most one letter in three. When the word has fewer than six letters, the
difference is at most one letter, because two letters reach unrelated
names. For example: `totl` and `Not`.

### Drafts

A value line shows a draft's text as typed. Once `Run` or `Submit` leads
to the draft (`run.md`, Run bar, Starting a run), the editor shows the
draft's message (Block editor, Diagnostics). The line underlines the
draft's text from the error's position (`parser.md`, Errors), or all of it
for `E_NOT_TARGET`.

The message and the underline stay until the slot no longer has that
draft, or until the next `Run` or `Submit` leads to another diagnostic.
They are hidden only while the learner is filling the field. They stay
while the editor closes and opens again. Ending them when the editor
closes was rejected. A learner who closes it to read the problem or the
chart would come back to a field that looks fixed.

### Empty slots

A value line with no text shows its slot's hint (`blocks.md`, Notation,
Drawing), or `optional` for an optional slot, whether it has the
keyboard or not. For example: the two fields of an assignment read
`variable` and `value`.

`optional` is the same in every locale, for the reason that a hint is
(`blocks.md`, Notation, Drawing).

A chart node draws nothing for an `exprs` slot with no item, or for an
optional slot with no value.

## Value list

The value list is the list below a value line. It offers the entries that
the learner can choose at the caret, in groups chosen by what is before
the caret.

The value list reads the text before the caret, without the word being
typed (Value line, Words). It reads from the innermost parenthesis or
bracket still open there. While text is selected, it reads the text before
the selection (Value line, Selected text). That text gives one of four
places:

- Where it is empty or ends with an operator or a `,`, a value is
  expected.
- Inside a text, the value list has no row, because no entry can be chosen
  there. It shows `editor.inText`, which says to end the text with its
  quote.
- Where no expression ends at the caret (`parser.md`, Reading before a
  caret), the value list has no row, because no entry has a value to take.
  For example: `nums.`.
- Anywhere else, the caret is after a value.

Where a value is expected, the value list has:

- `Variables`: the variables visible at the block, most recently assigned
  first, each with its kind (`language.md`, Kinds)
- `Values`: the entries of group `values`, which are `Text`, `True`,
  `False`, `None`, `Empty list`, and `Empty dict`
- `Conditions`: `Not`
- `Calculate`: `Random whole number` and `Whole numbers in a range`, then
  a pair of parentheses labeled `editor.parentheses.label`
- `Your functions`: the program's own functions as calls, then
  `Modules ▸`

In `Your functions`, each function is labeled as its call, and
`editor.ownFunction` explains it. The label writes each parameter as its
hint (`blocks.md`, Notation, Drawing). For example: `greet(name)`,
`roll()`.

`Modules ▸` opens the same module groups as the block menu's `Modules ▸`
(Block menu).

After a value, the value list has the entries whose `on` includes the kind
of the expression before the caret (`blocks.md`, Value list entries). That
expression is the one that ends at the caret (`parser.md`, Reading before
a caret). The entries are in these groups:

- `Calculate` for a number or a text
- `Conditions` for a true/false value
- `Items` for a list, a text, a dict, or an object
- `Compare` and `Convert` for every kind

After a value of no known kind, the value list has every entry that takes
a value.

The row of an entry or of the parentheses writes what choosing it writes
(Choosing), with its name beside it. Each slot that the choice doesn't
fill is written as its hint (`blocks.md`, Notation, Drawing). For example:

- after `nums`: `len(nums)` beside `Number of items`
- where a value is expected: `not value` beside `Not`, and `(value)`
  beside `Parentheses`

These rows were rejected:

- The name alone, because it doesn't say what the choice writes into the
  line.
- The name first, with the form after it, because the learner would then
  read the form last.

The groups always come in this order: `Variables`, `Values`,
`Conditions`, `Calculate`, `Items`, `Compare`, `Convert`,
`Your functions`. The value list leaves out a group with no row.

The value list scrolls, and its last row is `Show all`. `Show all` lists
every entry that the learner can choose at the caret, in the order of the
groups:

- where a value is expected: every entry
- after a value: every entry that takes a value

The value list has no `Show all` in three cases:

- while a word is typed
- once `Show all` is chosen
- where the value list has no row

Hovering a row highlights it. ↑ and ↓ move the highlight one row. From the
last row, ↓ goes to the first, and from the first row, ↑ goes to the last.
`Show all` is a row too: the highlight reaches it, and Enter or a click
chooses it.

A value list with no row shows `editor.noItems`, except inside a text and
in a receiver (Receivers).

Each group's name says what the learner does with a value, not the kind of
block. The names `Combine`, `Other`, `Totals`, `Order`, and `Functions`
were rejected, because each misleads or heads only one or two rows.

`Variables` offers no `v + 1`. Offering it for an index or a bound would
tie the value list to two block definitions (`blocks.md`, The block
definition).

### Choosing

An entry chosen after a value takes that value into its first slot:

- An operator goes between the value before the caret and the next one. It
  binds by the precedence of `emitter.md`, within the innermost
  parenthesis or bracket still open. An operator is an entry whose block
  definition has a precedence.
- An entry whose first slot binds as an atom (`blocks.md`, Notation) takes
  the value just before the caret, as Python binds it. For example:
  `Item at a position` after `i + nums` makes `i + nums[]`.
- Any other entry takes the expression before the caret, because the value
  list offered the entry for the kind of that expression. For example:
  `As text` after `i < n` gives `str(i < n)`. `As text` on `n` alone would
  fail when run.

The learner therefore builds a value from left to right, as it is typed
and read. If the learner chose `abs` first, they would have to build the
value again inside it.

A choice writes the entry, as `unparse` writes it, in place of the value
that it takes or of the word being typed:

- The value that the entry takes goes into its first slot.
- Each slot that the choice doesn't fill stays empty. The choice leaves
  out a separator that only such slots follow.
- The caret goes to the first slot that the choice doesn't fill, or after
  the text when there is none.

For example:

- `len(nums)` after `nums`, the caret after it
- `total + ` after `total`
- `nums[]` after `nums`, the caret inside the brackets
- `random.randint()`, the caret inside the parentheses, where a value is
  expected
- `""`, the caret between the quotes, for `Text`
- `()`, the caret inside, for the parentheses

While text is selected, a choice writes the entry in place of the
selection.

A learner changes an operator by typing its keys, not by clicking it,
because a click in a text field moves the caret.

### Receivers

A receiver is a slot that declares `kind`: a method's `obj`
(`blocks.md`, Slots). The value list of its value line depends on the
line's text:

- When the text is only the word being typed, or nothing, the value list
  has only `Variables`. They are the visible variables of that kind, most
  recently assigned first, and then those of no kind, each with its kind.
- Otherwise, it is a value line's value list (Value list).

For example: the list of an `insert` offers `evens` and `nums`, then a
parameter. After `rows[`, it offers what any value line offers where a
value is expected.

Offering every value where the line's text is only a word was rejected.
The receiver is a variable far more often than anything else. A value of
another kind, such as `True`, can't take the method.

A receiver's `Variables` has no `Show all` after it, because the list
already has every row that it could have.

Where no visible variable has that kind or no kind, that value list has no
row. It shows `editor.noList`, which says to store a list in a variable
first. For example:
`No variable holds a list here yet. Store a list in one first, such as evens ← [].`

In a receiver's line, when a choice leaves only a variable in the line,
the keyboard moves to the next field. A choice of a target does the same
(Targets). The learner therefore types `evens`, Enter, and the value in
turn. A variable chosen inside the receiver, such as `i` after `rows[`,
keeps the keyboard in the line, because the receiver isn't complete yet.

## Targets

A `target` slot that declares no `names` (Block editor) is a value line
whose text writes a target (`language.md`, Statements, Targets). Text that
writes anything else stays a draft, which `validate()` reports as
`E_NOT_TARGET` (`language.md`, Expressions, Drafts). The line's value list
leaves out the rows whose choice would write no target.

The learner types an item as Python writes it, of a variable of any kind,
a parameter included. For example: `nums[j]`, `heap[i]`. A list of names
with an item form of each variable was rejected, because it would repeat
what a value line does after a value. It could also offer the form only
for a variable whose kind is known, and never for a parameter.

The value list of a target's line depends on the line's text:

- When the text is only the word being typed, or nothing, and the slot has
  `binds` (`blocks.md`, The block definition): the name list (Name list)
- When the text is only the word being typed, or nothing, and the slot has
  no `binds`: the variables visible at the block
- After the target's variable: the entries that keep a target. For
  example: `Item at a position`.
- Inside the target's slots: a value line's value list, without
  `This problem`

The first two of these lists have no `Show all`, because each already has
every name that it could list.

A new variable's row writes the word exactly as typed.

In a target's line, when a choice leaves a target in the line, the
keyboard moves to the next field. After the last field, it moves to the
editor itself (Block editor). The learner therefore types `total`, Enter,
and the value in turn. Staying in the line was rejected, because a target
is a name far more often than an item. A second Enter there would close
the editor before its value.

## Name list

A binding target's line offers the name list where the line's text is only
the word being typed, or nothing (Targets). The name list has:

- in `main`, under `This problem`: the names of the `expect.variables` of
  the challenge's first test, in that order
- in `main`, under `Variables`: main's other variables, which are the
  inputs and the names assigned in `main`, in program order
- in a function, under `Variables`: the function's parameters and the
  names assigned in its body

The name list leaves out these names:

- the loops' variables, because no other variable may have their names
  (`language.md`, Scope, Names a definition can't take)
- the names that only the block being edited assigns. The name being typed
  would otherwise list itself as a variable that the program already has.

The expected names come first, because a verdict compares
`expect.variables` by name. A learner who names `total` differently would
otherwise fail without a visible reason. Fixed common names, such as `i`,
`count`, and `found`, were rejected, because the learner would read them
before the names that the problem needs.

Each name shows its kind (`language.md`, Kinds).

While a word is typed, the name list keeps the names that the word
matches, as a value line matches a name (Value line, Words). It also
offers a new variable's row for a typed name that it doesn't have, when
`language.md`, Identifiers, allows the name. The row has the name first,
because the row writes it into the line, and then `New variable` in place
of the kind. For example: `to` beside `New variable`.

### Renaming a variable

The name list offers a rename's row when both of these are true:

- The learner types a name over the variable that a target names.
- Another statement of the routine reads or assigns that variable.

The row comes after the rows that change the target alone.

The row writes the new name beside `Rename <old> in <n> statements`.
`<n>` counts the statements that the rename changes, this one included.
For example: typing `s` over `total` in `total ← 0` on `sum-to-n` offers
`s` beside `New variable` and `s` beside `Rename total in 2 statements`.

Choosing a rename's row renames the variable (`language.md`, Edits,
Renaming), as one undoable edit. Choosing any other row changes the target
alone, so the assignment then stores into another variable.

The name list leaves the row out when `language.md`, Edits, Renaming,
doesn't allow the rename. For example: for an input, or for a new name
that the rename refuses.

The name list offers the rename because a learner who changes one
assignment leaves the variable's other uses without a value. A separate
`Rename <name>…` command was rejected. A learner who doesn't find it still
types over the name and changes one assignment.

## Captions

Every statement block may have a caption in the learner's own words
(`language.md`, Captions). A condition in symbols doesn't say what it is
for, and a caption can.

The learner types the caption in the editor's caption field
(`editor.caption.label`). The field's hint reads `optional`
(`editor.caption.hint`).

The application never translates the caption and never asks for it.

A chart node whose block has a caption shows the caption alone, in place
of its notation or its condition. While the block has a draft, the chart
node shows its notation instead, with each draft's text or each empty
slot's hint.

A loop over values with a caption shows it on its check, and its take
keeps its text.

Hovering a chart node whose block has a caption shows the text that the
caption replaces: its notation, its condition, or its check's text.

The `Python` tab writes the caption as a comment above the statement
(`emitter.md`). A `comment` block definition was rejected, because it
would draw Python's `#` on the chart.

## Explanation line

The explanation line at the foot of the editor explains what the value
list highlights or the caret is in:

| What it explains | What the line shows |
| --- | --- |
| an entry | its name and its help (`blocks.md`, Catalog keys), then how to type its keys, when it has `typed` (`editor.typeKeys`: `Type %.`) |
| the parentheses | their label with `editor.parentheses.help`, and how to type them |
| an input of the problem | its kind (`editor.explain.input`) |
| a parameter | `editor.explain.parameter` |
| a name set nowhere yet | that choosing it makes a new variable, which gets its value there (`editor.explain.newVariable`) |
| a rename's row | that it renames `<old>` to `<new>` wherever the routine uses it, with the other statements that it changes |
| any other variable | its name with its kind and the statement that first gives it a value (`A number variable. It first gets a value in: i ← 1.`, `editor.explain.variablePlain` when it has no kind) |
| inside an operation's slot | the operation's name and notation, as the paragraph under this table says |
| a word that matches nothing | the closest name (Value line), or `editor.nothingLike` when none is close |
| the editor itself (Block editor) | that Enter closes the editor and keeps the selection, that Esc closes it and clears the selection, and that the editor's `Delete`, or Enter and then Delete, removes the block (`editor.explain.editor`) |
| anything else | the block definition's help (`block.<key>.help`) |

Inside an operation's slot, the line reads the text before the caret as
the value list reads it (Value list). It shows:

- The operation's name, which is that of the entry offered after the kind
  of the value in its first slot. For example: `Join with another list`
  for `+` after a list.
- The operation's notation. Each slot is the text in it, or its hint when
  it has no text (`blocks.md`, Notation, Drawing). A slot's text is in
  parentheses where the chart writes them. The slot that the caret is in
  is underlined. For example: `dp[value]`, with `value` underlined.

The line writes the name of what it explains, such as an entry's name, on
a line of its own above the rest. Writing the name beside the rest was
rejected, because a long name left the help a narrow column beside it.

Where several rows apply, the line shows the first of these:

- a word that matches nothing
- what the value list highlights, other than `Show all`, whose name says
  what it does
- the operation with the caret in one of its slots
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
