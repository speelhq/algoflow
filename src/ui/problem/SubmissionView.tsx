// The submission in the `Result` tab. A wrong answer is its rows and
// nothing else: the title, `k of n cases passed`, one chip per case, the selected
// case's rows with the first differing row highlighted, and `Watch this case`. An accepted one
// says what comes next.
import { useMemo } from "react";
import { PlayIcon } from "lucide-react";
import type { Challenge } from "@/challenges";
import { nextProblem } from "@/challenges/next";
import { firstDifferingRow, resultRows } from "@/challenges/rows";
import { errorText, localize, t } from "@/i18n/t";
import { cn } from "@/lib/utils";
import { useEditor } from "@/store/editor";
import { isRunMode, useMode } from "@/store/mode";
import { findProgressStatus, useProgress } from "@/store/progress";
import { useRun } from "@/store/run";
import { useSubmission } from "@/store/submission";
import { navigate, routeHash } from "@/ui/app/route";
import { openInPlayground } from "@/ui/editor/programs";
import { Button, buttonVariants } from "@/ui/primitives/button";
import { MarkIcon } from "@/ui/run/MarkIcon";
import { Markdown } from "@/ui/text/Markdown";
import { Heading } from "@/ui/text/Heading";
import { revealSolution, startRun } from "./actions";
import { caseText } from "./caseText";
import { ResultRows } from "./ResultRows";

function Chips({ challenge }: { challenge: Challenge }) {
  const results = useSubmission((s) => s.results);
  const selected = useSubmission((s) => s.selected);
  const selectTest = useSubmission((s) => s.selectTest);
  const accepted = useSubmission((s) => s.accepted);
  return (
    <div
      // A line of cases stands 16 px below the one above, so the 28 px buttons' press areas don't
      // overlap (`pages.md`, Buttons).
      className="flex flex-wrap gap-x-1.5 gap-y-4"
      role="group"
      data-testid="case-chips"
    >
      {challenge.tests.map((test, index) => {
        const pass = results[index]?.status === "pass";
        const label = (
          <>
            <MarkIcon
              mark={pass}
              label={t(pass ? "result.chipPass" : "result.chipFail")}
              className="size-3.5"
            />
            <span className="keep-spaces">{caseText(test.inputs)}</span>
          </>
        );
        // The chips of an accepted submission select nothing.
        if (accepted) {
          return (
            <span
              // oxlint-disable-next-line react/no-array-index-key -- a case is its index in the tests
              key={index}
              className="inline-flex items-center gap-1 rounded-lg border border-pass/60 px-2.5 py-1 font-mono text-[0.8rem] text-pass"
              data-chip
            >
              {label}
            </span>
          );
        }
        return (
          <Button
            // oxlint-disable-next-line react/no-array-index-key -- a case is its index in the tests
            key={index}
            variant="outline"
            size="sm"
            aria-pressed={index === selected}
            className={cn(
              "font-mono",
              pass ? "border-pass/60 text-pass" : "border-destructive/60 text-destructive",
              index === selected && (pass ? "bg-pass/10" : "bg-destructive/10"),
            )}
            onClick={() => selectTest(index)}
            data-chip
          >
            {label}
          </Button>
        );
      })}
    </div>
  );
}

/** The selected case's rows, the first differing one highlighted, or its error message. */
function SelectedRows({ challenge }: { challenge: Challenge }) {
  const selected = useSubmission((s) => s.selected);
  const result = useSubmission((s) => s.results[s.selected]);
  const outcome = useSubmission((s) => s.outcomes[s.selected]);
  const test = challenge.tests[selected];
  const rows = useMemo(
    () => resultRows(test?.expect, outcome ?? { stdout: [], vars: {} }),
    [test, outcome],
  );
  if (!test || !result) return null;
  return (
    <ResultRows
      rows={rows}
      differingRow={result.status === "fail" ? firstDifferingRow(rows) : null}
      error={result.status === "error" ? errorText(result.error) : undefined}
      expected={test.expect.stdout !== undefined}
    />
  );
}

/** `Next problem →`, or `Plan complete` with `Back to Problems` after a plan's last. */
function NextProblemView({ id }: { id: string }) {
  const entries = useProgress((s) => s.entries);
  const next = nextProblem(id, (other) => findProgressStatus(entries, other));
  if (next.kind === "complete") {
    return (
      <div className="flex items-center gap-3">
        <span className="font-semibold">{t("result.planComplete")}</span>
        <a href={routeHash({ page: "problems" })} className={buttonVariants()}>
          {t("result.backToProblems")}
        </a>
      </div>
    );
  }
  return (
    <Button onClick={() => navigate({ page: "problem", id: next.id })}>
      {t("result.nextProblem")}
    </Button>
  );
}

function AcceptedSubmission({ challenge }: { challenge: Challenge }) {
  const first = useSubmission((s) => s.outcomes[0]);
  const setTab = useEditor((s) => s.setTab);
  // The chart stays the run's in run mode.
  const runMode = isRunMode(useMode());
  return (
    <>
      {first?.done.type === "done" && (
        <p className="text-xs" data-testid="steps">
          {t("result.steps", { steps: first.done.visits })}
        </p>
      )}
      {challenge.takeaway && (
        <section>
          <Heading className="mb-1">{t("result.whatYouUsed")}</Heading>
          <Markdown text={localize(challenge.takeaway)} />
        </section>
      )}
      {/* 12 px apart, so two 32 px buttons' press areas don't overlap (`pages.md`, Buttons). */}
      <div className="flex flex-col items-start gap-3">
        <Button variant="outline" onClick={() => setTab("python")}>
          {t("result.seePython")}
        </Button>
        <Button variant="outline" disabled={runMode} onClick={() => revealSolution(challenge.id)}>
          {t("result.compare")}
        </Button>
        <Button variant="outline" onClick={() => openInPlayground(localize(challenge.title))}>
          {t("problem.openInPlayground")}
        </Button>
        <NextProblemView id={challenge.id} />
      </div>
    </>
  );
}

export function SubmissionView({ challenge }: { challenge: Challenge }) {
  const submitting = useSubmission((s) => s.submitting);
  const results = useSubmission((s) => s.results);
  const accepted = useSubmission((s) => s.accepted);
  const selected = useSubmission((s) => s.selected);
  const selectCase = useRun((s) => s.selectCase);
  if (submitting) {
    return <p className="text-muted-foreground">{t("result.submitting")}</p>;
  }
  const passed = results.filter((result) => result.status === "pass").length;
  return (
    <div className="space-y-4" data-testid="submission">
      <h2
        className={cn("text-lg font-semibold", accepted ? "text-pass" : "text-destructive")}
        data-testid="verdict"
      >
        {t(accepted ? "result.accepted" : "result.wrong")}
      </h2>
      {!accepted && <p>{t("result.passedCount", { k: passed, n: challenge.tests.length })}</p>}
      <Chips challenge={challenge} />
      {accepted ? (
        <AcceptedSubmission challenge={challenge} />
      ) : (
        <>
          <SelectedRows challenge={challenge} />
          <Button
            onClick={() => {
              selectCase(selected);
              startRun({ watch: true });
            }}
          >
            <PlayIcon aria-hidden />
            {t("result.watch")}
          </Button>
        </>
      )}
    </div>
  );
}
