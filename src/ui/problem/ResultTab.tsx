// The `Result` tab for one case: the case selector (the same choice as the Input
// chart nodes) with `Submit` beside it, and in run mode the narration under `Step` and the
// variables of the shown frame, over `Output` beside `Expected`; the chosen case's verdict and
// its first differing row once the run has ended there. In build mode: the selector, and `Output`
// beside the chosen case's `Expected`.
import { useMemo } from "react";
import type { Challenge } from "@/challenges";
import { firstDifferingRow, resultRows } from "@/challenges/rows";
import { t } from "@/i18n/t";
import { cn } from "@/lib/utils";
import { mainVars } from "@/runtime/outcome";
import { isRunMode, useMode } from "@/store/mode";
import { useRun } from "@/store/run";
import { useSubmission } from "@/store/submission";
import { assignmentText, valueText } from "@/ui/chart/text";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/ui/primitives/select";
import { Button } from "@/ui/primitives/button";
import { MarkIcon } from "@/ui/run/MarkIcon";
import { startSubmit } from "./actions";
import { caseText } from "./caseText";
import { Narration } from "./Narration";
import { ResultRows } from "./ResultRows";
import { SubmissionView } from "./SubmissionView";

function CaseSelector({ challenge }: { challenge: Challenge }) {
  const caseIndex = useRun((s) => s.caseIndex);
  const selectCase = useRun((s) => s.selectCase);
  // The case stays the run's in run mode.
  const runMode = isRunMode(useMode());
  const items = challenge.tests.map((test, index) => ({
    value: index,
    label: caseText(test.inputs),
  }));
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs tracking-wide text-muted-foreground uppercase">
        {t("result.case")}
      </span>
      <Select
        items={items}
        value={caseIndex}
        disabled={runMode}
        onValueChange={(value) => typeof value === "number" && value >= 0 && selectCase(value)}
      >
        <SelectTrigger className="font-mono text-xs" data-testid="case-selector">
          <SelectValue className="keep-spaces" />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value} className="font-mono text-xs">
              <span className="keep-spaces">{item.label}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** The case selector and `Submit`, which judges every case it lists. */
function CaseBar({ challenge }: { challenge: Challenge }) {
  const runMode = isRunMode(useMode());
  const submitting = useSubmission((s) => s.submitting);
  return (
    <div className="flex items-center justify-between gap-2">
      <CaseSelector challenge={challenge} />
      <Button
        variant="outline"
        className="border-selection/60 bg-selection/10"
        disabled={runMode || submitting}
        onClick={startSubmit}
      >
        {t("result.submit")}
      </Button>
    </div>
  );
}

function Variables() {
  const state = useRun((s) => s.state);
  const frame = useRun((s) => s.frame);
  const shown = state?.frames[frame];
  if (!state || !shown) return null;
  return (
    <section>
      <h3 className="mb-1 text-xs tracking-wide text-muted-foreground uppercase">
        {t("result.variables")}
      </h3>
      <ul className="flex flex-wrap gap-1.5" data-testid="variables">
        {[...shown.vars].map(([name, value]) => (
          <li
            key={name}
            className="keep-spaces rounded-full border px-2.5 py-0.5 font-mono text-xs"
          >
            {assignmentText(name, valueText(value, state.heap))}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The submission, while one is shown, else the run of the chosen case. */
export function ResultTab({ challenge }: { challenge?: Challenge }) {
  const submitted = useSubmission((s) => s.submitting || s.results.length > 0);
  return (
    <div className="space-y-4">
      {challenge && <CaseBar challenge={challenge} />}
      {submitted && challenge ? (
        <SubmissionView challenge={challenge} />
      ) : (
        <RunResult challenge={challenge} />
      )}
    </div>
  );
}

/** The rows of the run shown, empty in build mode; a Playground program has no `Expected`. */
function RunResult({ challenge }: { challenge: Challenge | undefined }) {
  const building = !isRunMode(useMode());
  const caseIndex = useRun((s) => s.caseIndex);
  const stdout = useRun((s) => s.stdout);
  const state = useRun((s) => s.state);
  const verdict = useRun((s) => s.verdict);
  const test = challenge?.tests[caseIndex];
  const rows = useMemo(
    () =>
      resultRows(test?.expect, {
        stdout: building ? [] : stdout,
        vars: building || !state ? {} : mainVars(state),
      }),
    [test, building, stdout, state],
  );
  const differingRow = verdict ? firstDifferingRow(rows) : null;

  return (
    <div className="space-y-4" data-testid="result-tab">
      {!building && (
        <>
          <Narration />
          <Variables />
        </>
      )}
      {verdict && (
        <p
          className={cn(
            "font-semibold",
            verdict.status === "pass" ? "text-pass" : "text-destructive",
          )}
          data-testid="case-verdict"
        >
          <MarkIcon
            mark={verdict.status === "pass"}
            label={null}
            className="mr-1 inline size-4 align-[-0.125em]"
          />
          {t(verdict.status === "pass" ? "result.casePassed" : "result.caseFailed")}
        </p>
      )}
      <ResultRows
        rows={rows}
        differingRow={differingRow}
        expected={test?.expect.stdout !== undefined}
        printed={building || verdict ? undefined : stdout.length}
      />
    </div>
  );
}
