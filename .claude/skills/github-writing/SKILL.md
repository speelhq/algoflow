---
name: github-writing
description: Writes or edits the text of a GitHub issue, pull request, comment, or commit message in this repository - the template's sections, the title, the Summary, the citations of the spec, Done when, a pull request's body, and a commit's subject. Use whenever you file, edit, or comment on an issue, write a pull request's title or body, or write a commit message, including inside /issue and /milestone.
---

# Writing issues, pull requests, comments, and commits

An issue's readers are the developer, who decides a `decision`, and
`/issue` and `/milestone`, which work from it. An issue holds only what
they need to decide and to start the work. It points at what the spec and
the code say rather than copying it, because a copy goes stale while the
issue waits. Write every text as `CLAUDE.md`, Writing, says.

## Issues

- Read the template for the issue's kind in `.github/ISSUE_TEMPLATE/`
  first, and give the body its sections. Its `about` line says when that
  kind applies, and its comments say what each section holds. No tool
  applies the template for you.
- Give the issue the template's label.
- Give the issue the milestone of the earliest open release that needs
  it. A release can't close while its milestone has an open issue. A
  release needs the issue when any of these holds:
  - the release's exit criterion needs the issue
  - a learner meets the issue's fault while doing what the release's
    goal names
  - an issue of the release waits on the issue
- Leave the milestone empty when no open release needs the issue.
  `/issue` doesn't start an issue without a milestone, and `/milestone`,
  Plan, tests the issue again.
- Under a section that doesn't apply, write `None` and the reason, because
  a missing section looks forgotten. A section that its template marks as
  optional may be left out when it has nothing to hold.
- Title a problem to decide or fix as a sentence that states a fact ("The
  run bar has no Step over"). Title a task with the work it names ("Rename
  getChallenge to findChallenge"). Write the title in plain words, without
  code formatting or quotation marks.
- Write the Summary so that a reader understands it without reading the
  source. In the Summary, format as code only the names, values, and
  expressions that the issue is about, and quote nothing.
- When the work waits on open issues or pull requests, write one line,
  such as `Waits on #34 and #47.`, after the Summary's paragraph, and name
  them nowhere else, so a reader sees at once whether the issue can start.
- When a `Waits on` line names an issue with no milestone or a later
  one, give the named issue the milestone of the waiting issue. Do the
  same for the issues that the named issue waits on, because the release
  now needs them all.
- When the work is larger than one pull request (`CLAUDE.md`, Issues and
  pull requests), file a parent issue and one sub-issue for each pull
  request, and add each sub-issue to the parent.
- In the Spec section, cite and quote statements as
  `docs/spec/README.md`, Citations from outside the spec, says.
- In Observed, give the inputs, the actions or the command, and the
  output, so a reader can repeat it. Say so when a fact is read from the
  code rather than run.
- Point at code by its function and file. Give a line number only inside
  pasted output or in a link pinned to a commit, because lines move with
  every edit.
- Write the facts as they stand. Give history only when it tells a reader
  where to look.
- Write Done when as a list, one condition per item.
- When a fact changes, edit the body, and add a comment that says what
  changed, so the body stays the one place a reader reads.
  `pnpm issues <n>` checks that the issue's citations still find their
  statements.
- Close an issue that a change only makes moot as not planned, with a
  comment that names the change, because `Closes` records an issue as
  completed.
- Record an idea for a learner's problem as an issue labeled `challenge`
  that names the study plan it joins.

## Pull requests

Title a pull request as a commit subject (Commit messages). Open its
body with one sentence on what it does, then fill in each section of
`.github/pull_request_template.md` as the section's comment says.

Name each issue that the pull request resolves in the section Closes,
and name an issue with a closing keyword nowhere else. A commit message
that names one closes the issue when a rebase merge puts the commit on
`develop`, so `pnpm commits` refuses it.

## Commit messages

Write a commit message in Conventional Commits form:

- an imperative subject that names the concrete change, such as
  `fix(ui): keep the spaces a text holds`, in about 50 characters and at
  most 72, because GitHub cuts a longer subject short in its lists
- a scope that is a folder of `src/`, or `scripts`, `docs`, or `ci`
- a body only when the reason isn't evident from the subject
- no trailers, including `Co-Authored-By`
