// The block editor's width, its height while it lists, and its distance from the chart node and
// from the canvas's edge; the chart makes room for its width on the chart node's right.

/** 32 rem, as `w-lg` is, so the width follows the browser's font size (`editor.md`, Block editor). */
export const EDITOR_WIDTH_REM = 32;
/** While a list is shown, bounded by the canvas's height (`editor.md`, Block editor). */
export const EDITOR_HEIGHT = 480;
export const EDITOR_GAP = 8;

/** The editor's width in px at the page's font size, which a rem is. */
export function editorWidthPx(): number {
  return EDITOR_WIDTH_REM * parseFloat(getComputedStyle(document.documentElement).fontSize);
}
