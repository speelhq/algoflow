// Spans of a block's text in the editor, each drawn in its style (`blocks.md`, Notation, Drawing).
import { cn } from "@/lib/utils";
import { spanStyle } from "@/ui/chart/style";
import type { NotationSpan } from "@/ui/chart/text";

/** Each span in its style, a hint's with `hintClass` too. */
function drawSpans(spans: readonly NotationSpan[], hintClass: string) {
  return spans.map((span, i) => {
    const style = spanStyle(span);
    return (
      <span
        // oxlint-disable-next-line react/no-array-index-key -- spans are positional
        key={i}
        className={cn(
          style.colorClass,
          span.hint && hintClass,
          span.underline && "underline underline-offset-2",
        )}
        style={{ fontWeight: style.fontWeight }}
      >
        {span.text}
      </span>
    );
  });
}

export function Spans({ spans }: { spans: readonly NotationSpan[] }) {
  return drawSpans(spans, "");
}

/**
 * The spans of a row of the block menu or the value list: each hint in a box of the muted color,
 * so a part to fill reads neither as a group's heading nor as a label (`editor.md`, Block menu).
 */
export function RowSpans({ spans }: { spans: readonly NotationSpan[] }) {
  return drawSpans(spans, "rounded bg-muted px-1");
}
