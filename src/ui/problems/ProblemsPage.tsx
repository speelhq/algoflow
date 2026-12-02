// One section per study plan, in plan order; the status icons and plan counts come from
// progress.
import { CheckIcon, DotIcon, PlayIcon } from "lucide-react";
import { getPlanChallenges, findChallenge, PLANS, type Challenge, type Plan } from "@/challenges";
import { planAction, type FindStatus } from "@/challenges/next";
import { localize, t } from "@/i18n/t";
import { cn } from "@/lib/utils";
import { solvedCount, findProgressStatus, useProgress, type Progress } from "@/store/progress";
import { Header } from "@/ui/app/Header";
import { routeHash } from "@/ui/app/route";
import { useTitle } from "@/ui/hooks/useTitle";
import { buttonVariants } from "@/ui/primitives/button";

export function ProblemsPage() {
  useTitle(t("problems.title"));
  const entries = useProgress((s) => s.entries);
  return (
    <div className="flex h-full flex-col">
      <Header current="problems" />
      <main className="flex-1 overflow-y-auto px-6 py-4" data-testid="problems">
        {PLANS.map((plan) => (
          <PlanSection key={plan.id} plan={plan} entries={entries} />
        ))}
      </main>
    </div>
  );
}

function PlanSection({ plan, entries }: { plan: Plan; entries: Progress }) {
  const { problems } = plan;
  const findStatus: FindStatus = (id) => findProgressStatus(entries, id);
  const action = planAction(problems, findStatus);
  const solved = solvedCount(entries, problems);
  const next = action && findChallenge(action.id);
  return (
    <section className="mb-6" data-testid={`plan-${plan.id}`}>
      <div className="flex items-center gap-4 rounded-xl border bg-muted/40 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{localize(plan.title)}</h2>
          <p className="text-sm text-muted-foreground">{localize(plan.description)}</p>
        </div>
        <span className="text-sm text-muted-foreground">
          {t("problems.solved", { n: solved, m: problems.length })}
        </span>
        {action && (
          <a
            href={routeHash({ page: "problem", id: action.id })}
            className={buttonVariants({
              variant: action.kind === "continue" ? "default" : "outline",
            })}
          >
            {action.kind === "continue" && next ? (
              <>
                {t("problems.continue", { title: localize(next.title) })}
                <PlayIcon aria-hidden />
              </>
            ) : (
              t("problems.start")
            )}
          </a>
        )}
      </div>
      <ul className="mt-1">
        {getPlanChallenges(plan).map((challenge) => (
          <ProblemRow key={challenge.id} challenge={challenge} status={findStatus(challenge.id)} />
        ))}
      </ul>
    </section>
  );
}

/** Status icon, title, difficulty, topic tags; the row opens the Problem page. */
function ProblemRow({
  challenge,
  status,
}: {
  challenge: Challenge;
  status: ReturnType<FindStatus>;
}) {
  return (
    <li className="border-b">
      <a
        href={routeHash({ page: "problem", id: challenge.id })}
        className="grid grid-cols-[2rem_1fr_8rem_20rem] items-center gap-2 px-2 py-1.5 hover:bg-muted/60"
        data-testid={`problem-row-${challenge.id}`}
      >
        <span
          role="img"
          aria-label={t(`problems.status.${status ?? "untouched"}`)}
          className={cn(
            "flex size-6 items-center justify-center rounded-full border text-sm",
            status === "solved" && "border-solved bg-solved text-solved-foreground",
            status === "attempted" && "border-attempted text-attempted",
          )}
        >
          {status === "solved" && <CheckIcon aria-hidden className="size-4" />}
          {status === "attempted" && <DotIcon aria-hidden className="size-6" />}
        </span>
        <span>{localize(challenge.title)}</span>
        <span className="text-sm text-muted-foreground">
          {t(`challenge.difficulty.${challenge.difficulty}`)}
        </span>
        <span className="flex flex-wrap gap-1">
          {challenge.topics.map((topic) => (
            <span key={topic} className="rounded-full border px-2 text-xs text-muted-foreground">
              {t(`challenge.topic.${topic}`)}
            </span>
          ))}
        </span>
      </a>
    </li>
  );
}
