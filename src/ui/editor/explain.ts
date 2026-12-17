// The explanation line at the foot of the editor: what the list highlights or the caret
// is in, as a name and spans of text, each span marked when it is code; undefined leaves the
// block's help.
import { errorText, t, toCodeText, tParts, type MessageKey, type Params } from "@/i18n/t";
import { firstSetters, kindsAt, type Kinds } from "@/lang/kinds";
import type { Diagnostic, Expr, Name, Kind, NodeId, Program } from "@/lang/types";
import { findVisibleLoop, getHoldingRoutine } from "@/lang/scope";
import { getRoutineDef, isEmptyDraft } from "@/lang/walk";
import {
  assignmentSpans,
  isParenthesized,
  joinSpans,
  exprHint,
  exprText,
  placeholderValue,
  notationText,
  filledSpans,
  type NotationSpan,
  SEPARATOR,
} from "@/ui/chart/text";
import { exprLabel } from "./entries";
import { caretMatches, caretOperation, caretWordRows, wordAt, type TextLine } from "./caret";
import { PARENTHESES_KEY, type LineContext, type Row } from "./choices";
import { blockNotation } from "@/blocks/registry";

/**
 * A span of an explanation, marked `code` when it is code, drawn in JetBrains Mono: a key to type,
 * a variable's or a function's name, an operation's notation, the statement where a variable first
 * gets a value, a word that matches nothing, and the closest name to it (`pages.md`, Typefaces).
 * Any other span is words.
 */
export type ExplanationSpan = NotationSpan & { code?: true };

export type Explanation = {
  /** What is explained: a name, as spans, a variable's drawn as a variable; none for a refusal. */
  name: ExplanationSpan[];
  spans: ExplanationSpan[];
};

/** Spans as code. */
function asCode(spans: readonly NotationSpan[]): ExplanationSpan[] {
  return spans.map((span) => ({ ...span, code: true }));
}

/** A sentence of the catalog as spans, each parameter its caller marks as code a span of code. */
function sentenceSpans(key: MessageKey, params: Params = {}): ExplanationSpan[] {
  return tParts(key, params).map((part) =>
    part.code ? { text: part.text, code: true } : { text: part.text },
  );
}

/** A draft that Run or Submit led to: its error's message (`editor.md`, Value line, Drafts). */
export function explainDraft(diagnostic: Diagnostic): Explanation {
  return { name: [], spans: [{ text: errorText(diagnostic) }] };
}

/**
 * The editor itself, outside every field: how to close it and how to remove its block (`editor.md`,
 * Explanation line).
 */
export function explainEditor(): Explanation {
  return { name: [], spans: helpSpans(t("editor.explain.editor")) };
}

/** A help text, each piece in backticks a key to type. */
export function helpSpans(text: string): ExplanationSpan[] {
  return text
    .split("`")
    .map((piece, i): ExplanationSpan =>
      i % 2 === 1 ? { text: piece, code: true } : { text: piece },
    )
    .filter((span) => span.text !== "");
}

/**
 * What a receiver's value list reads where no variable can take the method (`editor.md`, Value
 * list, Receivers): `editor.noList`, its example a variable that stores an empty list.
 */
export function explainNoList(): ExplanationSpan[] {
  const example = assignmentSpans("evens", "[]");
  return tParts("editor.noList", { example: toCodeText(joinSpans(example)) }).flatMap(
    (part): ExplanationSpan[] => (part.code ? asCode(example) : [{ text: part.text }]),
  );
}

/** A kind as the editor names it (`language.md`, Kinds). */
export const kindName = (kind: Kind) => t(`editor.kind.${kind}`);

/** A variable of the routine that holds statement `at`: its kind and where it is first set. */
export function explainVariable(program: Program, at: NodeId, name: Name): ExplanationSpan[] {
  const routine = getHoldingRoutine(program, at);
  const def = getRoutineDef(program, routine);
  const kind = kindsAt(program, at).get(name);
  if (def === "main") {
    const input = program.inputs.find((candidate) => candidate.name === name);
    if (input) return sentenceSpans("editor.explain.input", { kind: kindName(input.kind) });
  } else if (def.params.includes(name)) return sentenceSpans("editor.explain.parameter");
  // A loop's variable is visible only inside its loop, which first gives it a value.
  const setter = findVisibleLoop(program, at, name) ?? firstSetters(program, routine).get(name);
  if (!setter) return sentenceSpans("editor.explain.newVariable", { name: toCodeText(name) });
  const statement = toCodeText(notationText(setter, program));
  return kind
    ? sentenceSpans("editor.explain.variable", { kind: kindName(kind), statement })
    : sentenceSpans("editor.explain.variablePlain", { statement });
}

/** A name a list offers: a variable of the routine, or a new one it makes. */
function explainName(program: Program, at: NodeId, name: Name, isNew: boolean): Explanation {
  return {
    name: [{ text: name, variable: true, code: true }],
    spans: isNew
      ? sentenceSpans("editor.explain.newVariable", { name: toCodeText(name) })
      : explainVariable(program, at, name),
  };
}

/** A help followed, when keys insert what it explains, by how to type them. */
function typedHelp(help: string, keys: string | undefined): ExplanationSpan[] {
  return helpSpans(keys === undefined ? help : `${help} ${t("editor.typeKeys", { keys })}`);
}

/** The row's explanation. */
function explainRow(row: Row, program: Program, at: NodeId): Explanation {
  switch (row.type) {
    case "variable":
    case "new":
      return explainName(program, at, row.name, row.type === "new");
    case "entry":
      return {
        name: [{ text: row.entry.label }],
        spans: typedHelp(row.entry.help, row.entry.declared.typed),
      };
    case "parentheses":
      return {
        name: [{ text: t("editor.parentheses.label") }],
        spans: typedHelp(t("editor.parentheses.help"), PARENTHESES_KEY),
      };
    case "function":
      return { name: asCode(functionLabel(row.fn)), spans: [{ text: t("editor.ownFunction") }] };
  }
}

/** A function as the lists name it, a call with each argument its parameter's hint: `double(x)`. */
export function functionLabel(fn: { name: string; params: readonly string[] }): NotationSpan[] {
  const params = fn.params.flatMap((param, i): NotationSpan[] =>
    i === 0 ? [{ text: param, hint: true }] : [{ text: SEPARATOR }, { text: param, hint: true }],
  );
  return [{ text: `${fn.name}(` }, ...params, { text: ")" }];
}

/** The edit distance of two words, ignoring case. */
function distance(a: string, b: string): number {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  let row = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= y.length; j += 1) {
      const cost = x[i - 1] === y[j - 1] ? 0 : 1;
      next.push(Math.min((row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1, (row[j - 1] ?? 0) + cost));
    }
    row = next;
  }
  return row[y.length] ?? 0;
}

/**
 * The closest name to a word that matches nothing, among the rows it can name: one letter in three
 * may differ, one at least (`editor.md`, Value line, Words). A variable's or a function's name is
 * code, and an entry's label is words.
 */
function closestName(
  word: string,
  rows: readonly Row[],
): { name: string; code: boolean } | undefined {
  const allowed = Math.max(1, Math.floor(word.length / 3));
  let best: { name: string; code: boolean; d: number } | undefined;
  for (const row of rows) {
    const named =
      row.type === "variable"
        ? { name: row.name, code: true }
        : row.type === "entry"
          ? { name: row.entry.label, code: false }
          : row.type === "function"
            ? { name: row.fn.name, code: true }
            : undefined;
    if (!named) continue;
    const d = distance(word, named.name);
    if (d <= allowed && (!best || d < best.d)) best = { ...named, d };
  }
  return best && { name: best.name, code: best.code };
}

/**
 * An operation's notation with the caret's slot underlined and each empty slot as its hint
 * (`blocks.md`, Notation, Drawing).
 */
function operationSpans(operation: Expr, current: Expr, program: Program): NotationSpan[] {
  const valueSpan = (value: Expr, name: string, index: number | undefined): NotationSpan => {
    const empty = isEmptyDraft(value);
    const text = empty ? exprHint(operation, name, index, program) : exprText(value, program);
    return {
      text,
      ...(empty ? { hint: true } : {}),
      ...(value === current ? { underline: true } : {}),
    };
  };
  return filledSpans(blockNotation(operation), (name) => {
    const held = placeholderValue(operation, name);
    switch (held?.role) {
      case "expr":
        if (!held.expr) return [];
        return isParenthesized(held.expr, held)
          ? [{ text: "(" }, valueSpan(held.expr, name, undefined), { text: ")" }]
          : [valueSpan(held.expr, name, undefined)];
      case "exprs":
        return held.items.flatMap((item, i) =>
          i === 0 ? [valueSpan(item, name, i)] : [{ text: SEPARATOR }, valueSpan(item, name, i)],
        );
      case "literal":
      case "operator":
        return [{ text: held.text }];
      default:
        return [];
    }
  });
}

/**
 * The explanation of a value line, with `highlighted` the row the list highlights; undefined leaves
 * the block's help. Where several apply, it is the first of a word that matches nothing, the row
 * highlighted, and the operation whose slot holds the caret (`editor.md`, Explanation line).
 */
export function explainLine(
  line: TextLine,
  ctx: LineContext,
  highlighted: Row | undefined,
  program: Program,
  at: NodeId,
): Explanation | undefined {
  const word = wordAt(line).text;
  if (word !== "" && caretMatches(line, ctx).length === 0) {
    const closest = closestName(word, caretWordRows(line, ctx));
    return {
      name: [{ text: word, code: true }],
      spans: closest
        ? sentenceSpans("editor.didYouMean", {
            name: closest.code ? toCodeText(closest.name) : closest.name,
          })
        : sentenceSpans("editor.nothingLike"),
    };
  }
  if (highlighted) return explainRow(highlighted, program, at);
  const inside = caretOperation(line, ctx.kinds);
  return inside && explainOperation(inside, ctx.kinds, program);
}

/**
 * An operation one of whose slots holds the caret: its entry's name, and its notation with that
 * slot underlined (`editor.md`, Explanation line).
 */
export function explainOperation(
  inside: { operation: Expr; value: Expr },
  kinds: Kinds,
  program: Program,
): Explanation {
  return {
    name: [{ text: exprLabel(inside.operation, kinds) }],
    spans: asCode(operationSpans(inside.operation, inside.value, program)),
  };
}
