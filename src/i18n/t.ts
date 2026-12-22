// Every user-visible string comes from a catalog. `en.json` is the only one; the `ja` slot
// takes `ja.json`, which with the locale switch is all Japanese adds.
import type { ErrorCode } from "./codes";
import en from "./en.json";
import { flatten } from "./flatten";

type Messages = typeof en;

type Leaves<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Leaves<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

export type MessageKey = Leaves<Messages>;
export type Locale = "en" | "ja";
/**
 * A parameter's value that is code, which a sentence draws apart from its words
 * (`docs/design/README.md`, Typefaces). The code that makes the value marks it, because only that
 * code knows what it is.
 */
export type CodeText = { code: string };
/**
 * A parameter's value of words and code in reading order, such as a location whose list no
 * variable holds: `a list` in words, then `[1]` as code.
 */
export type Phrase = ReadonlyArray<string | CodeText>;
export type Params = Record<string, string | number | CodeText | Phrase>;

export function toCodeText(text: string): CodeText {
  return { code: text };
}

// `import.meta.env` exists under Vite and Vitest only; scripts run with tsx.
// oxlint-disable-next-line typescript/no-unnecessary-type-conversion -- undefined under tsx
const DEV = Boolean(import.meta.env?.DEV);

const catalogs: Record<Locale, Record<string, string>> = { en: flatten(en), ja: {} };
let current: Locale = "en";

export function setLocale(locale: Locale): void {
  current = locale;
}

export function getLocale(): Locale {
  return current;
}

/** A piece of a catalog text: the text's own words, or a parameter's value, `code` when it is code. */
export type TextPart = { text: string; code: boolean };

/** A parameter's value as pieces of a sentence, the code of a phrase that follows code joined to it. */
function toValueParts(value: Params[string] | undefined): TextPart[] {
  if (typeof value !== "object") return [{ text: String(value), code: false }];
  if ("code" in value) return [{ text: value.code, code: true }];
  const parts: TextPart[] = [];
  for (const piece of value) {
    const part =
      typeof piece === "string" ? { text: piece, code: false } : { text: piece.code, code: true };
    const before = parts.at(-1);
    if (before?.code && part.code) before.text += part.text;
    else parts.push(part);
  }
  return parts;
}

/**
 * `text` cut into its own words and the value of each `{name}` placeholder that `params` holds; a
 * placeholder `params` has no value for stays as written. Empty words are left out, and an empty
 * value that is code stays, so a sentence draws it as code: a `print` that printed an empty line.
 */
function toTextParts(text: string, params: Params): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const match of text.matchAll(/\{(\w+)\}/g)) {
    const [whole, name = ""] = match;
    parts.push({ text: text.slice(at, match.index), code: false });
    parts.push(
      ...(Object.hasOwn(params, name)
        ? toValueParts(params[name])
        : [{ text: whole, code: false }]),
    );
    at = match.index + whole.length;
  }
  parts.push({ text: text.slice(at), code: false });
  return parts.filter((part) => part.code || part.text !== "");
}

export function interpolate(text: string, params?: Params): string {
  if (!params) return text;
  return toTextParts(text, params)
    .map((part) => part.text)
    .join("");
}

/** The text of `key` in the current locale, else in `en`, else the key itself. */
function catalogText(key: MessageKey): string {
  const text = catalogs[current][key] ?? catalogs.en[key];
  if (text === undefined) {
    if (DEV) console.warn(`i18n: unknown key "${key}"`);
    return key;
  }
  return text;
}

export function t(key: MessageKey, params?: Params): string {
  return interpolate(catalogText(key), params);
}

/**
 * The text that `t(key, params)` returns, cut into the text's own words and each parameter's
 * value, so a sentence can draw its code apart from its words.
 */
export function tParts(key: MessageKey, params: Params): TextPart[] {
  return toTextParts(catalogText(key), params);
}

/** The prefix of every catalog key of a block, through which the key check names them. */
export function blockPrefix(key: string): string {
  return `block.${key}.`;
}

/** The one place a registry key becomes a catalog key. */
function blockKey(key: string, part: string): MessageKey {
  return `${blockPrefix(key)}${part}` as MessageKey;
}

/** The one place an error code becomes a catalog key, which the key check names through it. */
export function errorKey(code: ErrorCode): MessageKey {
  return `error.${code}`;
}

export function blockText(key: string, part: string, params?: Record<string, string>): string {
  return t(blockKey(key, part), params);
}

/** The message of a diagnostic or runtime error. */
export function errorText(error: { code: ErrorCode; params: Params }): string {
  return t(errorKey(error.code), error.params);
}

/** A challenge-file text (`Localized`) in the current locale, falling back to `en`. */
export function localize(text: { en: string; ja?: string }): string {
  return text[current] ?? text.en;
}
