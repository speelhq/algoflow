// The highlight of a list that ↑ and ↓ move: the block menu's and the value list's (`editor.md`,
// Block menu; Value list).

/**
 * ↓ or ↑ in a list of `count` rows, from the highlighted row: one row on, wrapping round, and from
 * no row the first or the last. A disabled row takes the highlight too, as WAI-ARIA's listbox
 * pattern lets it, so ↑ and ↓ pass no row that the learner reads.
 */
export function stepRow(count: number, shown: number | null, step: 1 | -1): number | null {
  if (count === 0) return null;
  if (shown === null) return step > 0 ? 0 : count - 1;
  return (shown + step + count) % count;
}
