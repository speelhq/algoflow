# Views

A view is the rendering of one variable in the `Result` tab
(`pages.md`, Panel, Result tab). This file states how the tab chooses a view,
what the object graph draws, how a view shows what the current step
read and wrote, how the tab draws views, and which views the learner
may switch a list to.

## Choosing a view

The `Result` tab chooses one view per variable by its value:

| Value                       | View                                       |
| --------------------------- | ------------------------------------------ |
| int, float, str, bool, none | inline text                                |
| list of lists ≤ 30 × 30     | grid                                       |
| list of ≤ 40 values         | cards, each value as inline text           |
| other list                  | summary: `length N`, first five, last five |
| dict ≤ 50 entries           | key/value table                            |
| larger dict                 | summary                                    |
| obj                         | object card: class name and attributes     |

Inline text is a value written on one line (`pages.md`, Values on one
line).

The tab draws a list as cards, not as bars, although bars are the
usual picture of sorting, because every problem needs the numbers
themselves, and no list of the curriculum holds more than 40 values.
For example: a problem compares `9 > 7`, tests evenness, or reads `dp`
values.

A challenge never names a view, because the type of a value chooses
its view, and the learner's switch (Switching a view) is the one
override.

## Object graph

When any variable of the shown frame references an object, the tab also
draws one graph of every object reachable from the frame. The graph
holds:

- one card per object, with its class name and its scalar attributes
- one edge per attribute or list item whose value is a reference

The tab lays the graph out top-down and places each object at the depth
of its longest path from the roots.

When the graph holds more than 200 objects, the tab draws only the
objects that the last 20 events touched, and it shows `N objects`.

## Highlight

The tab highlights every ref that the events of the current step
(`stepEvents`) read or wrote, for 300 ms, in a color that the event
chooses:

- a `read`: blue
- a `write`, an `insert`, or a `remove`: orange

A ref that the step both reads and writes is orange, because the write
is what the step leaves behind. For example: the two items of a swap.

The tab shows a changed card by the step's events:

- writes that move values between places of one list, each carrying in
  `from` the place its value stood before (`interpreter.md`, Events,
  `write`), so that their `from` places are the places they write: each
  card slides from its `from` place to its place in 200 ms. For example:
  the two cards of a swap slide past each other, and the cards of a
  `sort` slide to their sorted places.
- an `insert`: the new card appears at its place, and the cards after it
  slide one place right in 200 ms
- a `remove`: the card goes, and the cards after it slide one place left
  in 200 ms
- any other write: the written card changes with no transition, so only
  the slide tells values that move apart from values that are set

## Drawing

This section states how the tab draws each step's views.

The cards view (Choosing a view) draws one card per item, each as wide
as its value's inline text, in rows that wrap at the panel's width, with
the item's index under its card. One row that scrolls sideways was rejected,
because it would hide the items that a step reads or writes past the
panel's edge.

The cards view of an empty list draws `[]`, as its inline text writes
it, because a view with no card would leave nothing after the
variable's name.

The summary view draws `length N` over the first five and the last five
items, each drawn as a card of the cards view with its index under it,
and `…` between the two groups, because the indexes tell where the last
five items stand.

The tab draws a list's cards with CSS transforms, each card keyed by the
item it holds: an `insert` gives its card a new key, a `remove` drops its
card's key, and every other card keeps its key. Keying the cards by index
was rejected, because after an insertion each card after it would show
another value in place instead of sliding.

The tab re-renders only the variables that the current step changed.

## Switching a view

The learner may switch a list variable's view to one of these views:

- `cards`
- `grid`, for a list of lists only
- `tree`

`tree` draws item `i` as a box whose children are the boxes of items
`2i + 1` and `2i + 2`. It lays the boxes out top-down by level. Each box
shows its index and its item as inline text.

The choice persists under the `localStorage` key `algoflow:views`.
That entry holds one choice per pair of a program's storage key
(`language.md`, Storage, Where a program is stored) and a variable's
name. The choice lives outside `Program`, because a choice in `Program`
would carry into the program's export and its diff with the code.
