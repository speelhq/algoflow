// `BlockDef.category`: the block menu's groups, the topics of the study plans, in this order
// (`editor.md`, Block menu).
export const CATEGORIES = [
  "output",
  "variables",
  "conditions",
  "loops",
  "lists",
  "functions",
] as const;

export type Category = (typeof CATEGORIES)[number];
