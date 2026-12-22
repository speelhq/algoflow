// The font of each span of the chart's text, and its width for `layout()`, measured in that font,
// as is the width of a field's code. Widths depend on the loaded fonts, so the cache is cleared each
// time fonts finish loading.
import { useSyncExternalStore } from "react";
import { estimatedWidth, type Measure } from "./layout";
import { spanStyle } from "./style";
import type { NotationSpan } from "./text";

/**
 * The font stack every chart node's text is drawn in (`docs/design/README.md`, Typefaces), a
 * variable of `src/ui/theme.css`.
 */
const CODE_STACK_VARIABLE = "--typeface-code";

/** The weight of a chart node's text, which a span without a weight of its own takes. */
const CHART_TEXT_WEIGHT = 400;

/**
 * The font a chart span is drawn in: the code stack, in its style's weight. A style sets it part by
 * part, because the `font` shorthand would reset the feature settings that turn ligatures off.
 */
export function chartSpanFont(span: NotationSpan): {
  fontFamily: string;
  fontWeight: number;
  fontSize: number;
} {
  return {
    fontFamily: `var(${CODE_STACK_VARIABLE})`,
    fontWeight: spanStyle(span).fontWeight ?? CHART_TEXT_WEIGHT,
    fontSize: 13,
  };
}

let context: CanvasRenderingContext2D | null | undefined;
const widths = new Map<string, number>();
/** Bumped whenever fonts finish loading: widths measured before then are stale. */
let loads = 0;
const listeners = new Set<() => void>();

function invalidateWidths(): void {
  loads += 1;
  widths.clear();
  for (const listener of listeners) listener();
}

if (typeof document !== "undefined") {
  document.fonts.addEventListener("loadingdone", invalidateWidths);
  void document.fonts.ready.then(invalidateWidths);
}

/**
 * The width in px of `text` in the code stack, or undefined before the stylesheet gives the stack.
 */
function measureCode(text: string, fontWeight: number, fontSize: number): number | undefined {
  const key = `${fontWeight} ${fontSize}|${text}`;
  const known = widths.get(key);
  if (known !== undefined) return known;
  context ??= document.createElement("canvas").getContext("2d");
  if (!context) return undefined;
  // A canvas reads no `var()`, so it takes the stack's value from the document. Before the
  // stylesheet applies the value is empty, and the caller estimates, uncached.
  const family = getComputedStyle(document.documentElement).getPropertyValue(CODE_STACK_VARIABLE);
  if (family.trim() === "") return undefined;
  context.font = `${fontWeight} ${fontSize}px ${family}`;
  const width = context.measureText(text).width;
  widths.set(key, width);
  return width;
}

export const measureText: Measure = (span) => {
  const { fontWeight, fontSize } = chartSpanFont(span);
  return measureCode(span.text, fontWeight, fontSize) ?? estimatedWidth(span);
};

/**
 * The width of `text` in the code stack, in em: a character that the code typeface lacks, such as
 * a kanji, is wider than its `ch`. Before the stylesheet gives the stack, each character is
 * estimated at the code typeface's `ch` of 0.6 em.
 */
export function codeWidthEm(text: string): number {
  return (measureCode(text, CHART_TEXT_WEIGHT, 100) ?? text.length * 60) / 100;
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** Changes each time fonts finish loading, so a layout measured before then is redone. */
export function useFontLoads(): number {
  return useSyncExternalStore(subscribe, () => loads);
}
