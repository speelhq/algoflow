// The narration in the `Result` tab, under the label `Step` and above `Variables`, because it names
// the values that `Variables` shows (`run.md`, Narration): one sentence for the run's position, an
// error's message in the error color. Its words are in Geist and its code in JetBrains Mono.
import { useShallow } from "zustand/react/shallow";
import { t, tParts } from "@/i18n/t";
import { cn } from "@/lib/utils";
import { useProgram } from "@/store/program";
import { useRun } from "@/store/run";
import { narratePosition } from "@/ui/run/narrate";
import { Code } from "@/ui/text/Code";

export function Narration() {
  const program = useProgram((s) => s.program);
  const position = useRun(
    useShallow((s) => ({
      step: s.step,
      total: s.total,
      outcome: s.outcome,
      stepEvents: s.stepEvents,
      activeNode: s.activeNode,
      state: s.state,
      frame: s.frame,
      pass: s.pass,
      difference: s.difference,
    })),
  );
  const told = narratePosition(position, program);
  return (
    <section>
      <h3 className="mb-1 text-xs tracking-wide text-muted-foreground uppercase">
        {t("result.step")}
      </h3>
      <p
        role="status"
        aria-live="polite"
        data-testid={told?.error ? "run-error" : "narration"}
        className={cn("keep-spaces min-h-6", told?.error && "text-destructive")}
      >
        {told &&
          tParts(told.narration.key, told.narration.params).map((part, i) =>
            // oxlint-disable-next-line react/no-array-index-key -- the parts of one sentence, in order
            part.code ? <Code key={i}>{part.text}</Code> : part.text,
          )}
      </p>
    </section>
  );
}
