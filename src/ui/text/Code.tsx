// Code inside a sentence of words, drawn alike wherever a sentence holds it: a challenge text's
// `code`, the narration's, and the explanation line's (`docs/design/README.md`, Typefaces).
import type { ReactNode } from "react";

export function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-muted px-1 font-mono text-[0.9em]">{children}</code>;
}
