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

/** Whether `text` holds each of `parts`, each after the one before it. */
function holdsInOrder(text: string, parts: readonly string[]): boolean {
  let from = 0;
  for (const part of parts) {
    if (part === "") continue;
    const at = text.indexOf(part, from);
    if (at < 0) return false;
    from = at + part.length;
  }
  return true;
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
    if (!holdsInOrder(normalize(file), normalize(quote).split(ELLIPSIS)))
      problems.push(`no quote "${normalize(quote)}" in ${name}`);
  }
  // A heading cited in several places is reported once.
  return [...new Set(problems)];
}
