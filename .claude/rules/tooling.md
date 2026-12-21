---
paths:
  - "package.json"
  - "pnpm-lock.yaml"
  - ".oxlintrc.json"
  - ".oxfmtrc.json"
  - "tsconfig*.json"
  - "vite.config.ts"
  - "playwright.config.ts"
  - ".github/**"
  - "scripts/**"
  - ".claude/**"
---

# Tooling

`scripts/check.ts`, with `scripts/lib/`, implements five parts of the
spec. Read them before you change it:

- `docs/spec/challenges/challenges.md`, Checks
- the CPython check in `docs/spec/runtime/interpreter.md`
- the checks in `docs/spec/ui/pages.md`, Catalogs
- the reference check in `docs/spec/README.md`, References
- the prose check in `docs/spec/README.md`, Checked wording

`scripts/citations.ts` implements the check of the issues' citations in
`docs/spec/README.md`, Citations from outside the spec, and shares the
reading of references with `scripts/check.ts`.

When you change the tooling:

- Keep `@types/node` on the major version in `.node-version`, because types
  from a later major accept APIs that CI's Node lacks, and every check would
  still pass.
- `pnpm lint` type-checks (`--type-check`) and `pnpm build` doesn't, so
  each type is checked once.
- Keep `pnpm check` a single script that runs the i18n check itself,
  because pnpm appends command-line arguments to the end of a script, so a
  second, chained script would receive `challenges/x.json`.
- Name no script after a command of npm that pnpm passes on, such as
  `issues`. `pnpm <name>` then runs npm's command instead of the script.
  For example: `pnpm issues` opened npm's bug page and checked no
  citation.
