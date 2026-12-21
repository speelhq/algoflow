# AlgoFlow

A block-based algorithm learning tool for people who have never programmed.
The learner builds a program as a flowchart, runs it on one input and
watches each step, compares the result with the expected one, and submits.
The blocks are a fixed subset of Python, and the `Python` tab shows the
program as a Python file. Everything runs in the browser, with no
server and no accounts.

## Running it

Requirements: Node 22 (`.node-version`), pnpm 10, and CPython 3.12 or later
for `pnpm check`.

```
pnpm install
pnpm dev        # the application at http://localhost:5173
```

The other commands are in `CLAUDE.md`.

## Where things are

| Path              | Holds                                                           |
| ----------------- | --------------------------------------------------------------- |
| `docs/spec/`      | the specification, one folder per area, with its reasons        |
| `docs/design/`    | how a design is made and kept, and each screen's design         |
| `src/`            | the application (`ARCHITECTURE.md` maps it)                     |
| `challenges/`     | the problems and the study plans, as JSON                       |
| `scripts/`        | `pnpm check`, `pnpm citations`, `pnpm commits`, and `pnpm size` |
| `e2e/`            | the end-to-end tests and their screenshots                      |
| `.claude/`        | the coding agent's rules per area, skills, agents, and hooks    |
| `ARCHITECTURE.md` | the code's structure: what each folder owns, and its spec       |
| `CLAUDE.md`       | how to work in this repository                                  |
