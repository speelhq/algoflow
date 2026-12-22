import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  MAX_WORDS,
  NOT_REWRITTEN,
  checkProse,
  countWords,
  findProseProblems,
  formatProse,
} from "./lib/prose";

const words = (count: number) => Array.from({ length: count }, () => "word").join(" ");
const LONG = `${words(MAX_WORDS + 1)}.`;
const messages = (text: string) => findProseProblems(text).map((p) => p.message);

describe("countWords", () => {
  it("counts a code span as one word and a reference in parentheses as none", () => {
    expect(countWords("The emitter writes `a = b + c` here")).toBe(5);
    expect(countWords("A draft (`language.md`, Expressions, Drafts) is text")).toBe(4);
    expect(countWords("The rule (Parentheses) applies")).toBe(3);
    expect(countWords("It fails (`language.md`, Data, Faults that `migrate()` rejects)")).toBe(2);
  });

  it("counts the words of any other parenthesis", () => {
    expect(countWords("A key (or two keys) opens it")).toBe(7);
  });
});

describe("the prose check", () => {
  it("passes a sentence of the most words, and reports a longer one", () => {
    expect(messages(`${words(MAX_WORDS)}.\n`)).toEqual([]);
    expect(messages(`${LONG}\n`)).toEqual([`a sentence of ${MAX_WORDS + 1} words`]);
  });

  it("ends a sentence at a period, a question mark, and an exclamation mark", () => {
    const half = words(MAX_WORDS - 5);
    expect(messages(`${half}. ${half}? ${half}! ${half}.\n`)).toEqual([]);
  });

  it("doesn't end a sentence at a period inside a code span or a number", () => {
    const half = words(MAX_WORDS - 5);
    expect(messages(`${half} \`a. b\` in 3.12 ${half}.\n`)).toHaveLength(1);
  });

  it("reads a sentence across lines, and reports the line it starts on", () => {
    const text = `# Title\n\nShort one. ${LONG.replaceAll("word word", "word\nword")}\n`;
    expect(findProseProblems(text)).toEqual([
      { line: 3, message: `a sentence of ${MAX_WORDS + 1} words` },
    ]);
  });

  it("reads each list item as a sentence of its own", () => {
    const half = words(MAX_WORDS - 5);
    expect(messages(`${half}:\n\n- ${half}\n- ${half}\n`)).toEqual([]);
    expect(messages(`- ${LONG}\n`)).toHaveLength(1);
  });

  it("skips a heading, a table row, and fenced code", () => {
    expect(messages(`## ${LONG}\n\n| ${LONG} |\n\n\`\`\`text\n${LONG}\n\`\`\`\n`)).toEqual([]);
  });

  it("reads a paragraph right under a heading or a table row", () => {
    expect(findProseProblems(`## Title\n${LONG}\n`).map((p) => p.line)).toEqual([2]);
    expect(findProseProblems(`| a |\n${LONG}\n`).map((p) => p.line)).toEqual([2]);
  });

  it("reports a length in rem and each Tailwind class, in a table row too", () => {
    expect(messages("In `text-sm md:px-2 bg-(--accent)`, the panel is 32 rem wide.\n")).toEqual([
      "the style value text-sm",
      "the style value md:px-2",
      "the style value bg-(--accent)",
      "the style value 32 rem",
    ]);
    expect(messages("| `Run` | 0.5rem |\n")).toEqual(["the style value 0.5rem"]);
  });

  it("passes a length in px and a command's flag", () => {
    expect(messages("A drag starts after 8 px. `--update-snapshots` writes them.\n")).toEqual([]);
  });
});

describe("checkProse", () => {
  it("reads the spec files that are rewritten, and no other file", () => {
    const root = mkdtempSync(join(tmpdir(), "algoflow-prose-"));
    const [waiting = ""] = NOT_REWRITTEN;
    const files = ["docs/spec/sample.md", "docs/design/README.md", waiting];
    for (const file of files) {
      mkdirSync(join(root, file, ".."), { recursive: true });
      writeFileSync(join(root, file), `${LONG}\n`);
    }
    const problems = checkProse({ root, files });
    rmSync(root, { recursive: true, force: true });
    expect(formatProse(problems)).toEqual([
      `docs/spec/sample.md:1 a sentence of ${MAX_WORDS + 1} words`,
      "prose: 1 problem(s)",
    ]);
    expect(formatProse([])).toEqual(["prose: ok"]);
  });

  it("exempts only files that exist", () => {
    const root = fileURLToPath(new URL("..", import.meta.url));
    expect([...NOT_REWRITTEN].filter((file) => !existsSync(join(root, file)))).toEqual([]);
  });
});
