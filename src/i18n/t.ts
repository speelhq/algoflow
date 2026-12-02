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
 * A parameter's value that is code, which a sentence draws apart from its words (`pages.md`,
 * Typefaces). The code that makes the value marks it, because only that code knows what it is.
 */
export type CodeText = { code: string };
export type Params = Record<string, string | number | CodeText>;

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

/** A parameter's value as a piece of a sentence. */
function toValuePart(value: Params[string] | undefined): TextPart {
  return typeof value === "object"
    ? { text: value.code, code: true }
    : { text: String(value), code: false };
}

/**
 * `text` cut into its own words and the value of each `{name}` placeholder that `params` holds; a
 * placeholder `params` has no value for stays as written. Empty pieces are left out.
 */
function toTextParts(text: string, params: Params): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const match of text.matchAll(/\{(\w+)\}/g)) {
    const [whole, name = ""] = match;
    parts.push({ text: text.slice(at, match.index), code: false });
    parts.push(
      Object.hasOwn(params, name) ? toValuePart(params[name]) : { text: whole, code: false },
    );
    at = match.index + whole.length;
  }
  parts.push({ text: text.slice(at), code: false });
  return parts.filter((part) => part.text !== "");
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

/** An error's params as its message writes them: `op`, a registry key, as that block definition's label. */
export function errorParams(params: Params): Params {
  const { op } = params;
  return typeof op === "string" ? { ...params, op: blockText(op, "label") } : params;
}

/** The message of a diagnostic or runtime error. */
export function errorText(error: { code: ErrorCode; params: Params }): string {
  return t(errorKey(error.code), errorParams(error.params));
}

/** A challenge-file text (`Localized`) in the current locale, falling back to `en`. */
export function localize(text: { en: string; ja?: string }): string {
  return text[current] ?? text.en;
}
