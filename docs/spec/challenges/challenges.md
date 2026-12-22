# Challenges

A challenge is a JSON file in `challenges/`. The application shows it to
the learner as a problem. This file states what a challenge contains, how
a submission is judged and recorded, and which problems each study plan
has.

## Schema

Each challenge is one file `challenges/<id>.json` of this shape:

```ts
export type Challenge = {
  id: string; // file name without .json
  title: Localized;
  difficulty: "easy" | "medium" | "hard";
  topics: Topic[]; // ≥ 1, from the topic list (`pages.md`, Problems page)
  description: Localized; // markdown
  inputs: InputDecl[]; // language.md
  tests: Test[]; // ≥ 3
  hints: Localized[]; // exactly 3 (Hints)
  takeaway?: Localized; // one sentence shown as `What you used` (`run.md`, Submission)
  module?: Name; // Modules and definitions
  defines?: Name[]; // Modules and definitions
  solution: Program; // inputs identical to `inputs`
};
export type Test = {
  inputs: Record<Name, Data>; // every input, a value of its kind (`language.md`, Kinds); shown by these values
  edge?: boolean; // Checks
  seed?: number; // default 1
  expect: { variables?: Record<Name, Data>; stdout?: string[] }; // ≥ 1
};
export type Localized = { en: string; ja?: string }; // ja: Checks
export type Topic = "output" | "variables" | "loops" | "conditions" | "lists" | "searching"
  | "sorting" | "recursion" | "dictionaries" | "classes";
```

A challenge's `id` is its challenge id.

Each test is a case: one set of inputs with its expectation.

## Checks

`scripts/check.ts` checks every challenge for:

- the schema (Schema)
- the `version`, `edge`, `ja`, and input-value rules (Checks)
- the input names
- `defines` (Modules and definitions)
- `solution`, validated as `language.md` states, with the built-in
  modules (`modules.md`, Built-in modules)
- `solution`, run on every test in the interpreter against `expect`
  (Judging)
- `solution`'s emitted Python, run in CPython against the interpreter's
  result (`interpreter.md`, CPython check)

`scripts/check.ts` doesn't check what the hints name (Hints). A reviewer
does.

`scripts/check.ts`, not `validate()`, checks the input names. An input has
no `NodeId` for a diagnostic, and no edit changes its name.

A `solution` has the `version` that `migrate()` returns (`language.md`,
Storage). The build bundles a challenge file as it is, so the
application shows a `solution` without calling `migrate()`.

Every challenge has at least one test with `edge: true`, a boundary
case. For example: an empty list, zero, or a single item.

A field marks an edge test, because a test has no name. The application
shows a test by its inputs.

Every value of a test's `inputs` is one that the blocks write. Its Python
text (`emitter.md`) parses (`parser.md`), so `Open in Playground` can make
it an assignment (`pages.md`, Help and `⋯`).

Every `Localized` text of a challenge, a plan, and a built-in module
has its `ja` text (`scope.md`, Product).

`scripts/check.ts` fails when a `ja` text of a challenge, a plan, or a
built-in module contains a word that the glossary avoids (`pages.md`,
Catalogs). The failure names the file, the field, and the word.

`scripts/check.ts` fails on:

- a plan member with no challenge file
- a member listed twice
- a challenge in two plans
- a challenge in no plan

`scripts/check.ts` fails on a plan with no members. The card of such a
plan would show `0 of 0 solved`, with no problem to start.

## Modules and definitions

Two fields tie a challenge to a module.

`module` names the learner module for the challenge's functions and
classes. An accepted submission then offers `Move to module <name>`
(`run.md`, Submission).

`defines` lists the names that the submission must define, in the program
or in a learner module. Submit refuses a listed name that resolves to a
built-in module (`run.md`, Submission). Otherwise, a submission that calls
the built-in module would pass, although the learner built nothing.

A learner who skipped a problem with `defines` can still start anywhere,
because the built-in module defines the same names.

`scripts/check.ts` requires `solution` to define every listed name
itself.

## Hints

The three hints name, in this order:

1. the block definition or module function to use
2. the shape of the loop or condition
3. the remaining step

The hints follow this order so that a learner without an instructor can
complete the problem after the third hint.

## Names

A challenge names its inputs, its expected variables, and the variables
of its `solution`.

A name says what the value is, in whole English words joined by `_`, such
as `total_seconds`. Three kinds of variable have shorter names:

- a number that mathematics names with a letter: one letter, such as
  `n`, `a`, `b`, and `c`
- the variable of a loop over values: the name that the application gives
  it (`language.md`, Edits, Loop variables)
- the table that a dynamic-programming problem fills: `dp`, as books on
  dynamic programming name it

These things have one name in every challenge:

- the list of numbers that a problem works on: `nums`
- the value that a search looks for: `target`
- the position that a problem finds in a list: `position`
- the largest value: `largest`
- a true or false result: a name that starts with `is_`, such as
  `is_prime`

Choosing the names of each problem on its own was rejected, because one
thing would then have several names. For example, a position would be
`found` in one problem and `at` in the next.

## Study plans

A study plan is a named, ordered list of challenges.

`challenges/plans.json` lists the study plans in display order:

```ts
export type Plan = {
  id: string; // unique among the plans
  title: Localized;
  description: Localized; // one line
  problems: string[]; // challenge ids, in order
};
```

The plans and their members are those of the curriculum (`scope.md`,
Curriculum, Study plans). `plans.json` lists a plan once the file of the
plan's first member exists. It lists the members whose files exist, in
the curriculum's order.

Every challenge is in exactly one plan, once. A challenge without a plan
waits as a `challenge` issue. In the application it would need a section,
an order, and a `Next problem` rule of its own.

The spec, not `plans.json`, decides what the curriculum is. No code checks
the plans against it, because the check would need a second copy of the
curriculum's table.

## Judging

A test passes when both hold:

- every `expect.variables` entry equals the final value of the
  main-level variable it names
- `expect.stdout` equals `stdout()` line by line

Equality compares:

- ints exactly
- floats within an absolute 1e-6
- strings, booleans, and none exactly
- lists element by element
- dicts by key set and values
- objects by class, attribute set, and attribute values

No list, dict, or object compares by identity.

A runtime error fails the test (`run.md`, Submission).

A submission is accepted only when every test passes.

Run (`run.md`, Run bar) uses one runner, with the inputs of the chosen
case (`chart.md`, Input chart nodes). It judges that case at the end of
the run (`pages.md`, Panel, Result tab).

Submit (`run.md`, Submission) judges every test, each on a runner of its
own, in batches (`interpreter.md`, Driver). It leaves the driver as it
is.

Run and Submit use the modules that the program uses (`modules.md`,
Resolution).

Run, Submit, and `scripts/check.ts` all get a test's verdict from
`src/challenges/judge.ts`.

## Progress

Progress records what the learner has done in each problem.

Progress persists under the `localStorage` key `algoflow:progress`, keyed
by challenge id, as
`Record<string, { status: "attempted" | "solved"; hints: number; solution: boolean }>`.

A browser tab adds a problem's entry when the learner first submits,
reveals a hint, or shows the solution. The entry's fields are:

- `status`: `attempted` until a submission is accepted, then `solved` for
  good
- `hints`: the number of hints revealed (`pages.md`, Panel, Problem
  tab)
- `solution`: whether the solution was shown (`pages.md`, Panel,
  Problem tab)

When a browser tab records progress, it reads the stored record, joins it
with its own, and writes the result. Writing only its own record would
erase what another tab recorded after this tab loaded.

The joined record has every entry of either record. Where both records
have an entry, the joined entry has:

- `solved` rather than `attempted`
- the larger `hints`
- `solution` as true, when either entry has it

Every field only grows, so a join loses nothing and needs no timestamp.

When the `storage` event fires for `algoflow:progress`, a browser tab
reads the key again and joins it with its own record. The event alone
isn't enough, because a write before it arrives would erase the other
tab's entry.

## Opening and bundling

Opening a problem:

- restores its program from `localStorage` (`language.md`, Storage)
- creates a program when none is stored, with an empty `main`, the
  challenge id as its `challengeId`, and the challenge's `inputs`
- discards any runner (`interpreter.md`, Driver, Controls)
- selects the first test's inputs for the Input chart nodes (`chart.md`,
  Input chart nodes)

The build bundles `challenges/*.json` and `plans.json`.

`src/challenges/index.ts` imports the challenge files with
`import.meta.glob`.

`scripts/check.ts` reads the files from disk.

## Plan tables

Each plan's section lists its problems in a table. In the tables:

- An input is written `name: default`.
- An expectation is `expect.variables`, unless it says `stdout`.
- In the column `edge tests`, an entry that begins with `edge:` is a test
  with `edge: true`. The text after `edge:` only describes the test.

## Values-and-decisions plan (`decisions`)

This section lists the problems of the `decisions` plan.

| challenge id    | difficulty, topics | inputs                | expectation                                                                                                                                                                       | edge tests                                                                        |
| --------------- | ------------------ | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| hello           | easy, output       | `name: "World"`       | stdout `Hello, World`                                                                                                                                                             | `edge: empty` `""` → `Hello, `; `"Ada"` → `Hello, Ada`                            |
| swap-values     | easy, variables    | `a: 3, b: 7`          | `a = 7`, `b = 3`, with a temporary variable                                                                                                                                       | `edge: equal` `5, 5`; negatives                                                   |
| rectangle       | easy, variables    | `width: 3, height: 4` | `area = 12`, `perimeter = 14`                                                                                                                                                     | `edge: 0` `width: 0, height: 5` → `0`, `10`; `1, 1` → `1`, `4`                    |
| minutes-seconds | easy, variables    | `total_seconds: 135`  | `minutes = 2`, `seconds = 15`                                                                                                                                                     | `edge: 0` → `0`, `0`; `60` → `1`, `0`                                             |
| even-or-odd     | easy, conditions   | `n: 7`                | stdout `odd`                                                                                                                                                                      | `edge: 0` → `even`; `-3` → `odd`                                                  |
| grade           | easy, conditions   | `score: 72`           | stdout `C`: `A` from 90, `B` from 80, `C` from 70, `D` from 60, else `F`                                                                                                          | `edge: 0` → `F`; `100` → `A`; each boundary                                       |
| max-of-three    | easy, conditions   | `a: 3, b: 9, c: 5`    | `largest = 9`                                                                                                                                                                     | `edge: equal` `3,3,3`; negatives                                                  |
| sort-three      | easy, conditions   | `a: 3, b: 1, c: 2`    | `a = 1`, `b = 2`, `c = 3`, by comparing two values and swapping them                                                                                                              | `edge: sorted` `1, 2, 3`; `3, 2, 1`; `2, 1, 2` → `1, 2, 2`                        |
| leap-year       | easy, conditions   | `year: 2024`          | `is_leap = True`                                                                                                                                                                  | `edge: 1900` → `False`; `2000` → `True`; `2023` → `False`                         |
| triangle-type   | medium, conditions | `a: 3, b: 4, c: 5`    | stdout `scalene`; checked in this order, `not a triangle` when a side is not less than the sum of the other two, `equilateral` when all three are equal, `isosceles` when two are | `edge: no triangle` `1, 2, 3`; `3, 1, 1` → `not a triangle`; `2, 2, 2`; `2, 2, 3` |

`hello` prints two values, `print("Hello,", name)`, not
`"Hello, " + name`. It is the first problem, so no problem has introduced
an operator yet.

## Loops plan (`loops`)

This section lists the problems of the `loops` plan.

| challenge id        | difficulty, topics       | inputs         | expectation                                                                                   | edge tests                                          |
| ------------------- | ------------------------ | -------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| countdown           | easy, loops              | `n: 5`         | stdout `5` … `0`, one per line, with `while`                                                  | `edge: 0` → `0`; `2` → `2`, `1`, `0`                |
| sum-to-n            | easy, loops variables    | `n: 10`        | `total = 55`                                                                                  | `edge: 0` → `0`; `1` → `1`                          |
| fizzbuzz            | easy, loops conditions   | `n: 15`        | stdout 1..n with `Fizz`, `Buzz`, `FizzBuzz`                                                   | `edge: 1`; `3`                                      |
| fibonacci           | easy, loops variables    | `n: 10`        | `fibonacci = 55`, the `n`th Fibonacci number, counting 0 as the 0th and 1 as the 1st          | `edge: 0` → `0`; `1` → `1`; `2` → `1`               |
| isqrt               | easy, loops              | `n: 20`        | `root = 4`, the largest whole number whose square is at most `n`, found by counting up        | `edge: 0` → `0`; `1` → `1`; `16` → `4`              |
| times-table         | easy, loops output       | `n: 3`         | stdout `1 x 1 = 1`, `1 x 2 = 2` … `3 x 3 = 9`, nine lines, the second number changing fastest | `edge: 1` → one line; `2` → four lines              |
| number-triangle     | easy, loops output       | `n: 3`         | stdout `1`, `1 2`, `1 2 3`, each line a text of the numbers from 1 separated by one space     | `edge: 1` → `1`; `4` → four lines                   |
| collatz             | medium, loops            | `n: 6`         | `steps = 8`                                                                                   | `edge: 1` → `0`; `7` → `16`                         |
| russian-peasant     | medium, loops conditions | `a: 13, b: 12` | `product = 156`, by halving `a` and doubling `b`, adding `b` when `a` is odd                  | `edge: 0` `a: 0` → `0`; `1, 9` → `9`; `8, 5` → `40` |
| pythagorean-triples | medium, loops conditions | `n: 20`        | `count = 6`, the triples `i < j < k <= n` with `i * i + j * j == k * k`                       | `edge: 4` → `0`; `5` → `1`; `10` → `2`              |

## Lists plan (`lists`)

This section lists the problems of the `lists` plan.

| challenge id      | difficulty, topics     | inputs                             | expectation                                                                                     | edge tests                                                      |
| ----------------- | ---------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| count-occurrences | easy, lists conditions | `nums: [3, 1, 3, 2, 3], target: 3` | `count = 3`                                                                                     | `edge: empty` → `0`; `target` absent → `0`                      |
| average           | easy, lists            | `nums: [70, 85, 90]`               | `mean = 81.666…`, the sum divided by the number of items                                        | `edge: one` `[100]` → `100.0`; `[1, 2]` → `1.5`                 |
| list-max          | easy, lists            | `nums: [4, 9, 2, 7]`               | `largest = 9`                                                                                   | `edge: one` `[7]`; `[-3, -1, -2]` → `-1`                        |
| index-of-max      | easy, lists searching  | `nums: [3, 8, 5, 8]`               | `position = 1`, the position of the first largest                                               | `edge: one` `[4]` → `0`; `[1, 2, 9]` → `2`                      |
| linear-search     | easy, lists searching  | `nums: [4, 9, 2, 7], target: 2`    | `position = 2`                                                                                  | `edge: missing` → `-1`; first of duplicates                     |
| filter-evens      | easy, lists conditions | `nums: [1, 2, 3, 4, 6]`            | `evens = [2, 4, 6]`, with `append`                                                              | `edge: empty` → `[]`; no evens → `[]`                           |
| double-items      | easy, lists            | `nums: [1, 2, 3]`                  | `nums = [2, 4, 6]` in place                                                                     | `edge: empty` → `[]`; negatives                                 |
| running-total     | easy, lists            | `nums: [3, 1, 4, 1]`               | `totals = [3, 4, 8, 9]`, the prefix sums                                                        | `edge: empty` → `[]`; one item                                  |
| longest-streak    | medium, lists          | `nums: [1, 1, 2, 2, 2, 3]`         | `longest_streak = 3`, the most equal values in a row                                            | `edge: empty` → `0`; `edge: one` `[7]` → `1`; `[1, 2, 3]` → `1` |
| second-largest    | medium, lists          | `nums: [4, 9, 2, 7]`               | `second_largest = 7`, the largest value below the largest; each list holds two different values | `edge: repeated largest` `[5, 5, 3]` → `3`; `[1, 2]` → `1`      |

## Sorting plan (`sorting`)

This section lists the problems of the `sorting` plan.

| challenge id   | difficulty, topics      | inputs                                      | expectation                                                                                                               | edge tests                                            |
| -------------- | ----------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| reverse-list   | easy, lists             | `nums: [1, 2, 3, 4]`                        | `nums = [4, 3, 2, 1]` in place with `swap`                                                                                | `edge: empty`; `edge: one`; odd length                |
| rotate-left    | easy, lists             | `nums: [1, 2, 3, 4]`                        | `nums = [2, 3, 4, 1]`, by shifting each item left                                                                         | `edge: empty`; `edge: one`                            |
| move-zeros     | medium, lists           | `nums: [0, 1, 0, 3, 12]`                    | `nums = [1, 3, 12, 0, 0]` in place, the other items in their order                                                        | `edge: empty`; no zeros; all zeros                    |
| bubble-sort    | medium, lists sorting   | `nums: [5, 3, 1, 4, 2]`                     | `nums = [1, 2, 3, 4, 5]`                                                                                                  | `edge: empty`; `edge: one`; `[2, 2, 1]`; sorted       |
| selection-sort | medium, lists sorting   | as bubble-sort                              | as bubble-sort                                                                                                            | as bubble-sort                                        |
| insertion-sort | medium, lists sorting   | as bubble-sort                              | as bubble-sort                                                                                                            | as bubble-sort                                        |
| binary-search  | medium, lists searching | `nums: [1, 3, 5, 7, 9, 11], target: 7`      | `position = 3`, `nums` unchanged                                                                                          | `edge: missing` → `-1`; `edge: empty`; first and last |
| merge-sorted   | medium, lists sorting   | `left: [1, 4, 6], right: [2, 3, 7]`         | `merged = [1, 2, 3, 4, 6, 7]`                                                                                             | `edge: empty` `left: []` → `right`; equal items       |
| counting-sort  | medium, lists sorting   | `nums: [3, 1, 2, 3, 0]`, values from 0 to 9 | `nums = [0, 1, 2, 3, 3]`, from a list of counts                                                                           | `edge: empty`; one value repeated                     |
| median         | easy, lists sorting     | `nums: [70, 90, 80, 60]`                    | `median = 75.0`, the mean of the two middle items with `/`, or the middle item itself when the length is odd, with `sort` | `edge: one` `[50]` → `50`; `[3, 1, 2]` → `2`          |

## Number-algorithms plan (`numbers`)

This section lists the problems of the `numbers` plan.

| challenge id      | difficulty, topics       | inputs                                          | expectation                                                                                                                 | edge tests                                           |
| ----------------- | ------------------------ | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| digit-sum         | easy, loops              | `n: 1234`                                       | `total = 10`                                                                                                                | `edge: 0` → `0`; `1000` → `1`                        |
| palindrome-number | easy, loops conditions   | `n: 12321`                                      | `is_palindrome = True`                                                                                                      | `edge: 0` → `True`; `123` → `False`; `120` → `False` |
| gcd               | easy, loops              | `a: 48, b: 18`                                  | `gcd = 6`, with `while b != 0`                                                                                              | `edge: zero` `48, 0` → `48`; `a < b`                 |
| is-prime          | easy, loops conditions   | `n: 29`                                         | `is_prime = True`                                                                                                           | `edge: 1` → `False`; `2` → `True`; `9` → `False`     |
| change-making     | easy, loops lists        | `amount: 1260, coins: [500, 100, 50, 10, 5, 1]` | `fewest = 6`, the fewest coins, taking the largest first                                                                    | `edge: 0` → `0`; `999` → `15`                        |
| to-binary         | medium, loops lists      | `n: 13`                                         | `bits = [1, 1, 0, 1]`, with `insert` at the front                                                                           | `edge: 0` → `[0]`; `1` → `[1]`; `8` → `[1, 0, 0, 0]` |
| prime-factors     | medium, loops lists      | `n: 60`                                         | `factors = [2, 2, 3, 5]`                                                                                                    | `edge: 1` → `[]`; `13` → `[13]`                      |
| sieve             | medium, lists loops      | `n: 30`                                         | `count = 10`, the primes up to `n`, with a list of flags                                                                    | `edge: 1` → `0`; `2` → `1`                           |
| luhn              | medium, loops conditions | `n: 79927398713`                                | `is_valid = True`, by the Luhn check digit                                                                                  | `edge: 0` → `True`; `79927398710` → `False`          |
| newton-sqrt       | medium, loops            | `n: 2.0`                                        | `root`, the square root, from `root ← (n + 1) / 2`, repeating `root ← (root + n / root) / 2` while `root * root - n > 1e-9` | `edge: 1.0` → `1.0`; `9.0` → `3.0`; `0.25` → `0.5`   |

## Data-structure plan (`structures`)

This section lists the problems of the `structures` plan.

`heap_push` and `heap_pop` compare heap items as the built-in `heap`
does (`modules.md`, Built-in modules, `heap`).

`heap-push` and `heap-pop` have `module: heap`. `dijkstra-heap` and
`astar-grid` use `heap_push` and `heap_pop` from the learner's `heap`
module or from the built-in one (`language.md`, Scope).

| challenge id   | difficulty, topics      | inputs                                            | expectation                                                                                                                                                 | edge tests                                                   |
| -------------- | ----------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| stack-balance  | medium, lists           | `text: "([]{})"`                                  | `is_balanced = True` with a list as stack                                                                                                                   | `edge: empty` → `True`; `"(]"`; `"(("`                       |
| bfs-grid       | hard, lists searching   | `grid: 5×5 of 0/1, start: [0, 0], goal: [4, 4]`   | `distance = 8`, table `seen`; frontier list used as a queue; `deltas = [[0,1],[1,0],[0,-1],[-1,0]]`                                                         | `edge: unreachable` → `-1`; start equal to goal → `0`        |
| heap-push      | medium, lists           | `heap: [], items: [5, 3, 8, 1]`                   | `heap = [1, 3, 8, 5]` after `heap_push(heap, item)` for each item: append, then sift up with `swap`; `defines: [heap_push]`                                 | `edge: empty` items → `[]`; one item                         |
| heap-pop       | medium, lists           | `heap: [1, 3, 8, 5]`                              | `smallest = 1`, `heap = [3, 5, 8]` via `heap_pop(heap)`: root out, last item to the root, sift down; `defines: [heap_pop]`                                  | `edge: one` → `heap = []`; `edge: two` `[2, 9]`; `[1, 1, 2]` |
| dijkstra-grid  | hard, lists searching   | `cost: 5×5 ints, start, goal`                     | `total`; frontier list, minimum removed by a program function `pop_min(frontier)`                                                                           | `edge: 1×1`; uniform costs                                   |
| dijkstra-heap  | hard, lists searching   | as dijkstra-grid                                  | same `total`; the frontier is a heap of `[distance, row, column]` kept with `heap_push` and `heap_pop`                                                      | as dijkstra-grid                                             |
| astar-grid     | hard, lists searching   | as bfs                                            | `distance = 8`, `expanded` at most bfs's; the frontier is a heap of `[estimate, row, column]` with `abs(row - goal_row) + abs(column - goal_column)` inline | as bfs                                                       |

## Dynamic-programming plan (`dp`)

This section lists the problems of the `dp` plan.

| challenge id | difficulty, topics | inputs                                                  | expectation                                | edge tests                                    |
| ------------ | ------------------ | ------------------------------------------------------- | ------------------------------------------ | --------------------------------------------- |
| coin-change  | hard, lists loops  | `coins: [1, 2, 5], amount: 11`                          | `fewest = 3`, list `dp` of length 12       | `edge: 0` → `0`; `coins [2], amount 3` → `-1` |
| knapsack     | hard, lists loops  | `weights: [1, 3, 4], values: [15, 20, 30], capacity: 4` | `largest = 35`, table `dp`                 | `edge: capacity 0` → `0`                      |
| lcs          | hard, lists loops  | `first: "ABCBDAB", second: "BDCABA"`                    | `length = 4`, table `dp` 8 × 7             | `edge: empty` → `0`                           |

## Verification

`pnpm check` passes for every challenge, every test in the interpreter
and in CPython, the plans, and the built-in modules (`modules.md`,
Built-in modules).
