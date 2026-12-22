// The writing rules of the spec that a program can check (`docs/spec/README.md`, Checked wording).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lineAt, lineStarts } from "./lines";
import { flatten, withoutFences } from "./references";

/** A sentence that is too long, or a style value, at a line of a spec file. */
export type ProseProblem = { file: string; line: number; message: string };

export const MAX_WORDS = 25;

const SPEC = /^docs\/spec\/.*\.md$/;
/**
 * The spec files not yet rewritten by the rules. The pull request that rewrites a file takes it
 * off this list, and the last one removes the list.
 */
export const NOT_REWRITTEN: ReadonlySet<string> = new Set([
  "docs/spec/blocks/blocks.md",
  "docs/spec/challenges/challenges.md",
  "docs/spec/language/language.md",
  "docs/spec/modules/modules.md",
  "docs/spec/runtime/emitter.md",
  "docs/spec/runtime/interpreter.md",
  "docs/spec/runtime/parser.md",
  "docs/spec/scope/scope.md",
  "docs/spec/ui/chart.md",
  "docs/spec/ui/editor.md",
  "docs/spec/ui/pages.md",
  "docs/spec/ui/run.md",
  "docs/spec/ui/views.md",
]);

/** A line whose text isn't a sentence: a heading or a table row. */
const NOT_PROSE = /^(?:#|[ \t]*\|)/;
const ITEM = /^[ \t]*(?:[-*+]|\d+\.) /;
/** A parenthesis that holds only a reference: a file's name, or a heading. */
const REFERENCE = /\((?:`[\w/.-]+\.md`|[A-Z])(?:`[^`]*`|[^()`])*\)/g;
const CODE = /`[^`\n]*`/g;
/** Where a sentence ends: a period, a question mark, or an exclamation mark before a space. */
const END = /[.?!](?=[)"]?(?: |$))/g;

/** A length in `rem`. One in `px` passes, because a touch, a drag, or the viewport can need one. */
const REM = /[\d.]+ ?rem\b/g;
/** A Tailwind class that gives a size, a space, a color, a line, or a typeface its value. */
const STYLE_CLASS =
  /(?<=[` ])(?:[\w-]+:)*-?(?:bg|text|font|tracking|leading|[pm][xytrblse]?|w|h|size|(?:min|max)-[wh]|gap|opacity|rounded|border|ring|shadow)-[\w./[\]()%-]+(?=[` ])/g;

/** The words of a sentence: a code span is one word, and a reference in parentheses is none. */
export function countWords(sentence: string): number {
  return sentence
    .replaceAll(REFERENCE, "")
    .replaceAll(CODE, "code")
    .split(/\s+/)
    .filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

/** The sentences that are too long and the style values in one spec file's text. */
export function findProseProblems(text: string): Array<{ line: number; message: string }> {
  const starts = lineStarts(text);
  const flat = flatten(withoutFences(text), false);
  const problems: Array<{ offset: number; message: string }> = [];
  let from = 0;
  for (const line of flat.text.split("\n")) {
    if (!NOT_PROSE.test(line)) {
      // A code span may hold a period, so its characters don't end a sentence.
      const masked = line.replaceAll(CODE, (span) => "`".repeat(span.length));
      let start = ITEM.exec(line)?.[0].length ?? 0;
      for (const end of [...[...masked.matchAll(END)].map((m) => m.index + 1), line.length]) {
        const words = countWords(line.slice(start, end));
        const first = start + (/^\s*/.exec(line.slice(start))?.[0].length ?? 0);
        if (words > MAX_WORDS)
          problems.push({ offset: from + first, message: `a sentence of ${words} words` });
        start = end;
      }
    }
    const styles = [...line.matchAll(CODE)].flatMap((span) =>
      [...span[0].matchAll(STYLE_CLASS)].map((m) => ({ at: span.index + m.index, value: m[0] })),
    );
    for (const match of line.matchAll(REM)) styles.push({ at: match.index, value: match[0] });
    for (const { at, value } of styles)
      problems.push({ offset: from + at, message: `the style value ${value}` });
    from += line.length + 1;
  }
  return problems
    .toSorted((a, b) => a.offset - b.offset)
    .map(({ offset, message }) => ({ line: lineAt(starts, flat.at[offset] ?? 0), message }));
}

/** Checks the spec files of `files` (paths relative to `root`, as `repoFiles` lists them). */
export function checkProse(opts: { root: string; files: readonly string[] }): ProseProblem[] {
  return opts.files
    .filter((file) => SPEC.test(file) && !NOT_REWRITTEN.has(file))
    .flatMap((file) =>
      findProseProblems(readFileSync(join(opts.root, file), "utf8")).map((problem) => ({
        file,
        ...problem,
      })),
    );
}

export function formatProse(problems: readonly ProseProblem[]): string[] {
  const lines = problems.map((p) => `${p.file}:${p.line} ${p.message}`);
  lines.push(`prose: ${problems.length === 0 ? "ok" : `${problems.length} problem(s)`}`);
  return lines;
}
