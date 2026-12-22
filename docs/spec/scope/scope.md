# Scope

AlgoFlow is a single-page web application. All of it runs in the browser.
This file states where it runs, who learns with it, and which problems it
has. This file governs the whole product.

## Product

This section states where the application runs, which languages it
offers, and how it reaches the learner.

### Platform

The application has no server and no accounts. It has no roles, so a
trainee and a self-learner use the same features. An instructor writes the
challenge files, the study plans, and the built-in modules in the
repository, not in the application.

### Viewport

The application targets viewports 1024 px wide or more. The learner works
by mouse and keyboard, or by touch. The smallest reference is the iPad
mini in landscape, which is 1133 px wide.

The bound is below the iPad mini in landscape, so every current iPad
passes in landscape. The 12.9-inch and 13-inch iPads are 1024 px or
1032 px wide in portrait, so they show the editor in portrait too. Every
smaller iPad in portrait and a phone are below the bound.

In a viewport narrower than 1024 px, the application shows `app.tooNarrow`
and no editor.

### Language

The application offers English and Japanese.

When a locale exists for the browser's language, the application starts
in that language. Otherwise it starts in English.

The learner switches the language in the header. The application stores
the choice in `localStorage`.

### Deployment

Once `main` passes its checks, CI deploys the application from `main` as
static assets to Cloudflare Workers, on `*.workers.dev`.

## The learner

This section states who the learner is and how the learner works through
the problems.

The learner might never have programmed. An instructor writes every
challenge's description, hints, and solution. With them, the learner can
complete the problem without an instructor (`challenges.md`, Hints).

### The loop within one problem

Within one problem, the learner works in a loop:

1. Read the problem's description.
2. Build the program.
3. Run it on one input and watch it.
4. Compare the result with the expected one.
5. Fix the program.
6. Submit, and move on to the next problem.

This loop shapes the UI. A design of cards that read as code lines, with
a blocks palette, a properties panel, and tabbed run panels, was rejected.
The rejected design:

- hides the control flow
- shows the values in a table apart from the program
- puts instructor tools beside the loop

### Across problems

Across problems, the learner moves functions and classes into a module
(`modules.md`, Operations). The learner then uses them in later problems
and in Playground programs (`modules.md`, Resolution).

A study plan connects its problems through modules, not through starter
programs. A problem that started from the previous solution would discard
the learner's own version. A module keeps that version. For example: when
a bug in the learner's `heap_pop` shows up again in `dijkstra-heap`, the
learner inspects their own function.

## Curriculum

This section states which problems the application holds and what the
learner solves them with.

### Study plans

The curriculum is exactly the problems of these study plans
(`challenges.md`, Study plans), in this order:

| Plan                                   | Problems, in order                                                                                                                           |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `decisions` Values and Decisions       | hello, swap-values, rectangle, minutes-seconds, even-or-odd, grade, max-of-three, sort-three, leap-year, triangle-type                       |
| `loops` Loops                          | countdown, sum-to-n, fizzbuzz, fibonacci, isqrt, times-table, number-triangle, collatz, russian-peasant, pythagorean-triples                 |
| `lists` Lists                          | count-occurrences, average, list-max, index-of-max, linear-search, filter-evens, double-items, running-total, longest-streak, second-largest |
| `sorting` Sorting and Searching        | reverse-list, rotate-left, move-zeros, bubble-sort, selection-sort, insertion-sort, binary-search, merge-sorted, counting-sort, median       |
| `numbers` Number Algorithms            | digit-sum, palindrome-number, gcd, is-prime, change-making, to-binary, prime-factors, sieve, luhn, newton-sqrt                               |
| `structures` Build the Data Structures | stack-balance, bfs-grid, heap-push, heap-pop, dijkstra-grid, dijkstra-heap, astar-grid                                                       |
| `dp` Dynamic Programming               | coin-change, knapsack, lcs                                                                                                                   |

A plan comes after every plan whose ideas its problems use.

A plan's first problem is no harder by `difficulty` (`challenges.md`,
Schema) than the last problem of the plan before it. Putting the problems
about the digits of a number in the `loops` plan was rejected. Their block
definitions first appear there, but a learner who has never programmed
finds these problems harder than reading a list.

Each problem is a known algorithm or a classic exercise. A problem that
only practices a part of a later problem was rejected, because the
learner would build nothing that they can name.

An idea is a block definition, a family of operators that one problem
needs together, or a pattern. For example: `//` and `%` are a family,
and prefix sums and a loop inside a loop are patterns.

Each problem after `hello` uses at most one idea that no problem before it
in the curriculum uses. With two new ideas, a learner who has never
programmed can't tell which one caused a mistake.

The order of a study plan's problems is part of the plan, because each
problem builds on the problems before it:

- The `decisions` problems add values, then decisions on them.
- The `loops` problems add repetition, up to a loop inside a loop.
- The `lists` problems read a list, then build one and change it.
- The `sorting` problems move items, then sort and search with those
  moves.
- The `numbers` problems first use the digits and the divisors of a
  number and give change greedily. They then build on those: a binary
  form, prime factors, the sieve, a check digit, and Newton's method.
- The `structures` problems go from a list as a stack, to a list as a
  queue, to the `heap` module.
- The `dp` problems go from one dimension to two, and then to strings.

### Blocks and modules

To solve any challenge, the learner needs only the block definitions of
`blocks.md` and the built-in modules (`modules.md`, Built-in modules).

### Playground programs

A Playground program has none of these:

- a `challengeId`
- inputs
- tests
- Submit

The learner can keep any number of Playground programs. The application
stores each one under its own Playground id (`language.md`, Storage).

## Acceptance

Every built-in challenge's `solution` passes all of the challenge's tests
in the interpreter. The Python that the emitter writes for that solution
passes the same tests in CPython 3.12 or later.
