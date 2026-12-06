// One variable of `Variables` in its view (`views.md`): a value on one line in a chip, or a list
// after its name as one card per item with the item's index under it, in rows that wrap at the
// panel's width (Drawing), or as its summary.
import { t } from "@/i18n/t";
import type { Heap, Value } from "@/lang/types";
import { assignmentFrame, assignmentText, valueText } from "@/ui/chart/text";
import { type Card, toView } from "./views";

function CardItem({ card }: { card: Card }) {
  return (
    <li className="flex flex-col items-center" data-testid="card">
      <span className="keep-spaces rounded-md border bg-background px-1.5 py-0.5 font-mono text-xs">
        {card.text}
      </span>
      <span className="font-mono text-[0.625rem] text-muted-foreground">{card.index}</span>
    </li>
  );
}

export function VariableView({ name, value, heap }: { name: string; value: Value; heap: Heap }) {
  const view = toView(value, heap);
  if (view.kind === "inline") {
    return (
      <li
        className="keep-spaces rounded-full border px-2.5 py-0.5 font-mono text-xs"
        data-view="inline"
        data-variable={name}
      >
        {assignmentText(name, view.text)}
      </li>
    );
  }
  const frame = assignmentFrame(name);
  return (
    <li
      className="flex w-full items-start gap-1.5 font-mono text-xs"
      data-view={view.kind}
      data-variable={name}
    >
      <span className="shrink-0 border border-transparent py-0.5 text-nowrap">{frame.before}</span>
      <ol className="flex min-w-0 flex-wrap items-start gap-1">
        {view.kind === "cards" &&
          (view.cards.length === 0 ? (
            <li className="border border-transparent py-0.5">{valueText(value, heap)}</li>
          ) : (
            view.cards.map((card) => <CardItem key={card.index} card={card} />)
          ))}
        {view.kind === "summary" && (
          <>
            <li
              className="basis-full border border-transparent py-0.5 font-sans text-muted-foreground"
              data-testid="summary-length"
            >
              {t("result.length", { n: view.length })}
            </li>
            {view.first.map((card) => (
              <CardItem key={card.index} card={card} />
            ))}
            <li aria-hidden className="border border-transparent py-0.5 text-muted-foreground">
              …
            </li>
            {view.last.map((card) => (
              <CardItem key={card.index} card={card} />
            ))}
          </>
        )}
      </ol>
      {frame.after && (
        <span className="shrink-0 border border-transparent py-0.5">{frame.after}</span>
      )}
    </li>
  );
}
