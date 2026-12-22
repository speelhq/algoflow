// Every character of every catalog text lies in a `unicode-range` of a face that the page loads
// for words, so no catalog text is drawn in a fallback font (`docs/design/README.md`, Typefaces).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import catalog from "@/i18n/en.json";
import { flatten } from "@/i18n/flatten";

const require = createRequire(import.meta.url);

type Range = [number, number];

/** A `unicode-range` descriptor as its code point ranges; a wildcard `?` spans 0 to F. */
function parseUnicodeRanges(descriptor: string): Range[] {
  return descriptor.split(",").map((item) => {
    const [from = "", to] = item.trim().replace(/^U\+/i, "").split("-");
    const range: Range = [
      Number.parseInt(from.replaceAll("?", "0"), 16),
      Number.parseInt(to ?? from.replaceAll("?", "F"), 16),
    ];
    expect(range.every(Number.isFinite), descriptor).toBe(true);
    return range;
  });
}

/**
 * The ranges of the faces that draw a catalog's text: the `@font-face` rules of `theme.css` and of
 * the packages it imports, whose family is in the words' font stack.
 */
function wordsRanges(): Range[] {
  const theme = readFileSync(new URL("./theme.css", import.meta.url), "utf8");
  const stack = /--typeface-words:([^;]+);/.exec(theme)?.[1] ?? "";
  const families = new Set([...stack.matchAll(/"([^"]+)"/g)].map(([, family]) => family));
  const imported = [...theme.matchAll(/@import "(@fontsource[^"]+)"/g)].map(([, name = ""]) =>
    readFileSync(require.resolve(name), "utf8"),
  );
  const faces = [theme, ...imported].flatMap((css) => [...css.matchAll(/@font-face\s*{([^}]*)}/g)]);
  const ranges = faces.flatMap(([, body = ""]) => {
    const family = /font-family:\s*['"]([^'"]+)['"]/.exec(body)?.[1];
    const descriptor = /unicode-range:([^;]+)/.exec(body)?.[1];
    return family && families.has(family) && descriptor ? parseUnicodeRanges(descriptor) : [];
  });
  expect(ranges.length).toBeGreaterThan(0);
  return ranges;
}

describe("typefaces", () => {
  it("draw every character of every catalog text from a face that the page loads for words", () => {
    const ranges = wordsRanges();
    const isLoaded = (code: number) => ranges.some(([from, to]) => from <= code && code <= to);
    const missing = Object.entries(flatten(catalog)).flatMap(([key, text]) =>
      // A `unicode-range` names code points, so the text is read as code points.
      // oxlint-disable-next-line typescript/no-misused-spread -- code points, not graphemes
      [...text]
        .filter((char) => !isLoaded(char.codePointAt(0) ?? 0))
        .map((char) => `${key}: ${char}`),
    );
    expect(missing).toEqual([]);
  });
});
