// The citations of an issue still find their statements (`docs/spec/README.md`, Citations from
// outside the spec): each reference names a heading that the cited file holds, and each quote
// is words that the cited file holds.
import { type Citable, unknownReferences } from "./references";

/**
 * A quote and the file it cites: `"words" (\`file.md\``. Its words hold no quotation mark, and the
 * parenthesis may follow a space.
 */
const QUOTE = /"([^"]+)"\s?\(`?([\w./-]+\.md)`?/g;
/** An ellipsis, which stands for words a quote leaves out. */
const ELLIPSIS = /\s*(?:…|\.\.\.)\s*/;

/** The text with every run of spaces and line breaks as one space, and no backquotes. */
function normalize(text: string): string {
  return text.replaceAll("`", "").replace(/\s+/g, " ").trim();
}

/** The problems of one issue's citations, each as a line to print. */
export function citationProblems(body: string, citable: Citable): string[] {
  const text = body.replaceAll("\r\n", "\n");
  const problems = unknownReferences(text, false, citable).map(
    (u) => `no heading "${u.heading}" in ${u.cited}`,
  );
  for (const match of text.matchAll(QUOTE)) {
    const quote = match[1] ?? "";
    const name = match[2] ?? "";
    const file = citable.texts.get(citable.byName.get(name) ?? name);
    if (file === undefined) continue;
    const held = normalize(file);
    // A quote that ends its sentence may add a period that the statement holds, or a comma that
    // it doesn't.
    const parts = normalize(quote)
      .replace(/[.,]$/, "")
      .split(ELLIPSIS)
      .filter((part) => part !== "");
    if (!parts.every((part) => held.includes(part)))
      problems.push(`no quote "${normalize(quote)}" in ${name}`);
  }
  // A heading cited in several places is reported once.
  return [...new Set(problems)];
}
