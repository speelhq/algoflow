// The block editor's width, its height while it lists, and its distance from the chart node and
// from the canvas's edge; the chart makes room for its width on the chart node's right.

/**
 * 32 rem, as `w-lg` is, so the width follows the browser's font size, or the canvas's width less its
 * margins on a narrower canvas (`editor.md`, Block editor).
 */
export const EDITOR_WIDTH_REM = 32;
/** While a list is shown, bounded by the canvas's height (`editor.md`, Block editor). */
export const EDITOR_HEIGHT = 480;
export const EDITOR_GAP = 8;

/**
 * The editor's 32 rem in px at the page's font size, which a rem is. The chart makes room for it;
 * on a canvas narrower than the editor, the chart node and the editor don't fit side by side at any
 * width the editor takes, so the room is the same.
 */
export function editorWidthPx(): number {
  return EDITOR_WIDTH_REM * parseFloat(getComputedStyle(document.documentElement).fontSize);
}
