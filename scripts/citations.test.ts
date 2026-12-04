import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { citationProblems } from "./lib/citations";
import { repoFiles } from "./lib/files";
import { readCitable } from "./lib/references";

// The spec file here is named so that no real spec file has its name, because the reference
// check reads this file's text too.
let root: string;

const SPEC = [
  "# Sample",
  "",
  "## Saving",
  "",
  "The application saves a program 500 ms after the last edit, and at once",
  "when the window loses focus. `migrate()` reads a stored program.",
  "",
].join("\n");

const problems = (body: string) =>
  citationProblems(body, readCitable({ root, files: repoFiles(root) }));

describe("the citation check", () => {
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "algoflow-citations-"));
    execFileSync("git", ["init", "-q"], { cwd: root });
    mkdirSync(join(root, "docs/spec/ui"), { recursive: true });
    writeFileSync(join(root, "docs/spec/ui/sample.md"), SPEC);
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("passes a quote that the cited file holds across a line break and without code spans", () => {
    expect(
      problems(
        '- "The application saves a program 500 ms after the last edit, and at once when the\n  window loses focus." (`sample.md`, Saving)\n- "`migrate()` reads a stored program." (`sample.md`, Saving)',
      ),
    ).toEqual([]);
  });

  it("passes a quote whose ellipsis stands for words left out", () => {
    expect(
      problems('"saves a program … when the window loses focus" (`sample.md`, Saving)'),
    ).toEqual([]);
  });

  it("passes a quote that ends in an ellipsis", () => {
    expect(problems('"The application saves a program..." (`sample.md`, Saving)')).toEqual([]);
  });

  it("reports a quote whose parts the cited file holds in another order", () => {
    expect(
      problems('"when the window loses focus … saves a program" (`sample.md`, Saving)'),
    ).toEqual(['no quote "when the window loses focus … saves a program" in sample.md']);
  });

  it("reports a quote that ends in a comma the cited file doesn't hold", () => {
    expect(problems('"a stored program," (`sample.md`, Saving)')).toEqual([
      'no quote "a stored program," in sample.md',
    ]);
  });

  it("reports a quote that the cited file no longer holds", () => {
    expect(
      problems('"saves a program when the browser hides the page" (`sample.md`, Saving)'),
    ).toEqual(['no quote "saves a program when the browser hides the page" in sample.md']);
  });

  it("reports a reference to a heading that the cited file doesn't hold", () => {
    expect(problems("`sample.md`, Storing, states it.")).toEqual([
      'no heading "Storing" in sample.md',
    ]);
  });

  it("reads no quote that cites a file the check doesn't read", () => {
    expect(problems('"anything at all" (`notes.md`, Saving)')).toEqual([]);
  });
});
