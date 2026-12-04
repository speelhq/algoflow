// The commit-message check (the github-writing skill, Commit messages).
import { describe, expect, it } from "vitest";
import { commitProblems, commitScopes } from "./lib/commits";

const scopes = new Set(["lang", "ui", "scripts", "docs", "ci"]);
const check = (message: string) => commitProblems(message, scopes);

describe("commitProblems", () => {
  it("accepts a type with or without a scope, a short subject, and a body", () => {
    expect(check("fix(lang): keep ids unique\n")).toEqual([]);
    expect(check("docs: name the scopes")).toEqual([]);
    expect(check("feat(ui)!: drop the old view\n\nThe view moved.\nIt reads the store.\n")).toEqual(
      [],
    );
  });

  it("refuses a subject that is not a Conventional Commit, an unknown type, or an unknown scope", () => {
    expect(check("Keep ids unique")).toEqual(["the subject is not `<type>(<scope>): <summary>`"]);
    expect(check("feature(lang): keep ids")).toEqual([
      '"feature" is not a Conventional Commits type',
    ]);
    expect(check("fix(store): keep ids")).toEqual([
      '"store" is not a scope: a folder of src/, or scripts, docs, or ci',
    ]);
  });

  it("refuses a subject of more than 72 characters", () => {
    const subject = `fix: ${"a".repeat(68)}`;
    expect(check(subject.slice(0, 72))).toEqual([]);
    expect(check(subject)).toEqual(["the subject has 73 characters, more than 72"]);
  });

  it("refuses a message ending in trailers, and a fixup or squash left unfolded", () => {
    expect(check("fix: keep ids\n\nThe reason.\n\nCo-Authored-By: someone <a@b.c>\n")).toEqual([
      "the message ends in a trailer",
    ]);
    expect(check("fix: keep ids\n\nReviewed-by: a\nSigned-off-by: b")).toEqual([
      "the message ends in a trailer",
    ]);
    expect(check("fix: keep ids\n\nCo-Authored-By: someone\n <a@b.c>")).toEqual([
      "the message ends in a trailer",
    ]);
    expect(check("fix: keep ids\n\nThe reason:\nthe store reads it first.")).toEqual([]);
    expect(check("fixup! fix: keep ids")).toEqual(["a fixup or squash is left unfolded"]);
    expect(check("squash! fix: keep ids")).toEqual(["a fixup or squash is left unfolded"]);
  });

  it("refuses a message that closes an issue with a keyword, in its subject or its body", () => {
    const closes = ["the message closes an issue, which only the pull request may"];
    expect(check("fix(ui): keep the caret\n\nFixes #12\n")).toEqual(closes);
    expect(check("fix: resolve #5")).toEqual(closes);
    expect(check("docs: close speelhq/algoflow#7\n")).toEqual(closes);
    expect(check("fix: keep ids\n\nCloses https://github.com/speelhq/algoflow/issues/8\n")).toEqual(
      closes,
    );
    expect(check("docs: name what #12 asks\n\nThe menu closes (#12) on Escape.\n")).toEqual([]);
  });
});

describe("commitScopes", () => {
  it("names each folder of src/, and scripts, docs, and ci", () => {
    const found = commitScopes(".");
    for (const scope of ["lang", "blocks", "runtime", "python", "store", "ui", "scripts", "ci"])
      expect(found.has(scope), scope).toBe(true);
    expect(found.has("main.tsx")).toBe(false);
  });
});
