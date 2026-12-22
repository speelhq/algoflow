# Modules

A module is a named set of functions and classes outside any program. The
learner defines a function or class once and uses it in many programs.
This file states what a module contains, how a program uses it, and what
the learner can do with it. It also defines the built-in modules.

## Schema

A module is one JSON value:

```ts
export type Module = {
  version: 1;
  name: Name; // a name as `language.md`, Identifiers, allows; its Python file is <name>.py (`emitter.md`)
  title?: Localized; // built-in modules only; a learner module shows `name`
  classes: ClassDef[];
  functions: FunctionDef[];
  cases: Case[]; // Cases
};
export type Case = {
  fn: Name; // a function of this module
  args: Data[]; // one per parameter
  expect: { returns: Data; args: Data[] }; // the value returned, and the arguments after the run
};
```

`validate()` (`language.md`) checks a module as a program with no `main`.
Node ids and names are unique within a module, as they are within a
program.

A module sits outside `Program`, because it belongs to the learner and not
to one program.

`Module` is Python's own word, which the learner meets again in `import`.
These names were rejected:

- `Functions`, because the block menu and the value list already have
  `Your functions`. The name also leaves out classes.
- `Library`, because it names one flat collection.

A built-in module comes with the application, as `modules/<name>.json`
(Built-in modules). It is read-only.

A learner module is one that the learner creates, clones, or imports
(Operations). The module store keeps it (Storage).

Module names are unique among learner modules, and unique among built-in
modules.

A learner module with a built-in module's name shadows it (`language.md`,
Scope). A program then uses the function that the learner rebuilt, and no
problem has to say which one to use.

## Resolution

Every module is visible to every program. A program uses a module by
calling one of its functions or constructing one of its classes
(`language.md`, Scope). Nothing in `Program` names a module.

`usedModules(program, modules): Module[]` is the set of modules that the
program's calls and `new` expressions resolve to, in name order. These
functions receive the set: `run` (`interpreter.md`, Runner), `emit`
(`emitter.md`), and `judge` (`challenges.md`, Judging).

### What a module function sees

A module function sees its parameters and the functions and classes of
its own module (`language.md`, Scope). Inside a module, a call of a
program's function or of another module's function gives `E_UNKNOWN_CALL`.
So does a `new` of a program's class or of another module's class.

A module uses no other module. No problem of the curriculum needs imports
between modules. They would need a dependency order, a check for cycles,
and more `from … import` lines in the emitted files.

### Running a module

A module has no `main`. Its page runs one function at a time
(`interpreter.md`, Modules).

The shown function's parameters are Input chart nodes in the form of
`chart.md`, Input chart nodes. Their menu lists that function's cases
(Cases).

After a run, `End` shows the returned value.

## Pages

The Modules page lists the modules, and the Module page shows one.

### Modules page

The Modules page (`#/modules`) has one row per module: learner modules
first, then built-in modules, each in name order. Built-in modules aren't
in the order of their titles, because the rows would move when the
language changes.

A row has the form of `pages.md`, Playground page, and shows:

- the name or title
- the number of functions and classes
- `Built-in`, on a built-in module

The page has `New module…` and `Import…` (Operations). `New module…` asks
for the name. Each learner module's row has `Export` and `Delete`.

### Module page

The Module page (`#/m/<name>`) has three parts:

- The top bar has `← Modules`, the name, undo, redo, and `⋯` with Help.
- The panel has the tabs of a Module page (`pages.md`, Tabs). The `Result`
  tab has `Test` (Cases) beside its case selector.
- The canvas has the chart, and the run bar over the chart's top right
  (`run.md`, Run bar). The bar below the chart has the path bar
  (`chart.md`, Charts and the path bar) and the zoom. The path bar's `▾`
  lists the module's functions and classes, `Add function`, and
  `Add class`.

`#/m/<name>/<fn>` opens the page with that function shown.

A learner module's canvas shows the band
`Your module. Changes reach every program that uses it.`

A built-in module's charts and attribute tables are read-only. Its
editors offer no editing, `Duplicate`, or `Delete`, and `▾` offers no
`Add`. Its top bar has `Clone` (Operations).

## Operations

This section states each operation on a module.

### `Move to module…`

`Move to module…` (`chart.md`, Charts and the path bar; `run.md`,
Submission) moves a function or a class into an existing or a new learner
module. Every program function and class that it references moves with it.
The program's calls then resolve to the module.

The move is one undoable edit of the program. Undoing it doesn't undo the
change to the module.

In an accepted submission, it reads `Move to module <name>` and moves into
the challenge's `module` (`challenges.md`, Modules and definitions).

### `Clone`

`Clone`, on a built-in module's page, creates a learner module with the
same name, content, and cases. The new module shadows the built-in one
(Schema) and opens for editing. `Copy to my modules` was rejected as the
label, because the learner meets the word "clone" again in programming.

`Copy into this program`, which would copy one module function into a
program, was rejected. The copy would shadow the module, so the same call
would resolve to something else.

### `Delete`

`Delete` lists the programs whose calls resolve to the module and asks for
confirmation. Afterward, those calls resolve to the built-in module of the
same name (`language.md`, Scope, Resolving a call). Without one, they give
`E_UNKNOWN_CALL` (`chart.md`, Editing on the chart).

### Export and import

A module exports as `<name>.algoflow-module.json`, which contains the
module's JSON value (Schema). A program export (`language.md`, Storage)
contains the modules that the program uses, under `modules`.

When the learner imports a module file or a program export, the
application:

1. validates each module by `version`, which is 1, as `migrate()` reads
   a program (`language.md`, Storage, Export and import)
2. adds the modules whose names are new
3. keeps existing ones unchanged, and reports
   `Kept existing module <name>`

### `Open <name>`

`Open <name>` on a module function or class (`editor.md`, Block editor;
`run.md`, Errors) opens its Module page in a second browser tab. The tab's
window name is `algoflow-module`, so the next `Open <name>` reuses the
tab.

The function's arguments come with it:

- From a run: the arguments of that call as they stood at its `call`
  event (`interpreter.md`, Controls).
- In build mode: the arguments that are literals.
- In any other case: no arguments.

`Open <name>` writes the arguments and the names of the module and the
function under the `localStorage` key `algoflow:handoff`. When the Module
page finds the key, it:

1. reads the key once and removes it
2. saves its pending edits
3. discards any run (`interpreter.md`, Controls)
4. shows the named function
5. sets the Input chart nodes' values from what it read (Resolution)

The program stays as it was in the first tab, a paused run included. In
the second tab, the learner can run the one function with that call's
arguments. A bug in `heap_pop` therefore shows up sooner than in hundreds
of steps of `dijkstra`.

Showing a module's charts and attribute tables within the program page was
rejected, because that page would need a second mode. In that mode, an
edit would change a module that other programs use.

The Module page opens in a tab, because two windows side by side would
each be narrower than 1024 px (`scope.md`, Product).

## Cases

A module change reaches every program, so a module needs tests of its
own. A case is a saved run, so the learner never writes a case from
scratch.

After a run of a function, `Save as case` in the `Result` tab adds a case.
The case stores the run's arguments, its returned value, and the
arguments after the run. The learner can delete a case.

Recording cases from an accepted submission was rejected, for these
reasons:

- No rule selects suitable calls. The first `heap_push` of a test pushes
  onto an empty heap, and a recursion makes thousands of calls.
- The cases would record the results of the learner's own function as
  correct, and the learner would never judge those results.

`Test` runs every case of the module, each on its own runner
(`interpreter.md`, Modules). The `Result` tab then shows `k of n passed`
and one chip per case, grouped by function, with the first failing case
selected. For the selected case, it shows:

- the arguments
- `Yours` beside `Expected` for the returned value and for the arguments
  after the run, compared by the judge's equality (`challenges.md`,
  Judging)
- `Watch this case`, with a play icon

`Move to module…` can place a function in a learner module that has a
built-in module's name. It then copies the built-in module's cases for the
function of that name, unless the learner module already has some. Those
cases test what the problem's own tests don't.

## Storage

One store is the only reader and writer of learner modules. It has
`list()`, `get(name)`, `put(module)`, and `remove(name)`.

The store persists learner modules under the `localStorage` key
`algoflow:modules`, as `Record<Name, Module>`. It saves an edit at the
times that the application saves a program's edit (`language.md`,
Storage).

The store reads `algoflow:modules` again on the window's `storage` event,
so an edit in one browser tab reaches the others. The application then
validates open programs again.

A run in progress keeps the modules that it began with (`interpreter.md`,
Runner), so its replays stay deterministic. A changed module neither stops
the run nor shows a message, and the next Run uses it.

## Built-in modules

The build bundles `modules/<name>.json` files as it bundles challenges
(`challenges.md`, Opening and bundling).

`scripts/check.ts` checks them in this order:

1. the Schema
2. name resolution within the module
3. emitting and compiling (`interpreter.md`, CPython check)
4. running every case in the interpreter and in CPython, and comparing
   the results by the judge's equality

A challenge's `solution` may use built-in modules (`scope.md`,
Curriculum), and uses no learner module.

### `heap`

The built-in module `heap`, whose title is `Heap`, defines two
functions:

- `heap_push(heap, x)` appends `x` and sifts it up with `swap`.
- `heap_pop(heap)` removes the root, moves the last item to the root,
  sifts it down, and returns the root.

Both compare items with `<`. When an item is a list, they compare its
item 0.
`heap_pop` on an empty list raises `E_POP_EMPTY`, from the list method that
it calls.

The names have a prefix, as `heapq.heappush` does, because a list already
has a method `pop`.

## Verification

Tests cover:

- the resolution and shadowing of names (`language.md`, Scope)
- the emitted files of a program that uses `heap` (`emitter.md`)
- the frames and visible steps of a module call and of Step over
  (`interpreter.md`, Modules; Controls)
- entry runs (`interpreter.md`, Modules)
- the export and import round trip
- `Test` verdicts
- the copying of a built-in module's cases
