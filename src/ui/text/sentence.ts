// A catalog sentence that holds code, such as the narration's and the explanation line's, cut
// into its words and its code (`pages.md`, Typefaces).
import { tParts, type MessageKey, type Params } from "@/i18n/t";

/**
 * The parameters of a sentence that hold code: a notation, a name, a location, or a value on one
 * line. The others hold words, such as a count, a kind, or `Yes` or `No`.
 */
const CODE_PARAMS: ReadonlySet<string> = new Set([
  "notation",
  "condition",
  "statement",
  "call",
  "what",
  "value",
  "a",
  "b",
  "fn",
  "name",
  "text",
]);

/** A piece of a sentence: its words, or code. */
export type SentencePart = { text: string; code: boolean };

/** The sentence of `key`, each parameter that holds code marked as code. */
export function toSentenceParts(key: MessageKey, params: Params = {}): SentencePart[] {
  return tParts(key, params).map((part) => ({
    text: part.text,
    code: part.param !== undefined && CODE_PARAMS.has(part.param),
  }));
}
