// What the judge sees of a run: final main-level variables as Data, stdout, and draws.
// Shared by the stores (which run in batches) and scripts/check.ts (which drains a run at once).
import { toData } from "@/lang/data";
import type { Data, Name } from "@/lang/types";
import type { Done, Runner, State } from "./types";

export type Outcome = {
  done: Done;
  stdout: string[];
  vars: Record<Name, Data>;
  draws: number[];
};

/** Whether a call of `next()` ended the run, also a call of a reader of the run's steps. */
export function isDone(next: object): next is Done {
  return "type" in next && (next.type === "done" || next.type === "error");
}

/** Calls `next()` until the run ends, at the latest at the event limit. */
export function finish(runner: Runner): Done {
  for (;;) {
    const next = runner.next();
    if (isDone(next)) return next;
  }
}

/** The main-level variables as Data: what the judge compares and the `Result` rows show. */
export function mainVars(state: State): Record<Name, Data> {
  const vars: Record<Name, Data> = {};
  for (const [name, value] of state.frames[0]?.vars ?? []) vars[name] = toData(value, state.heap);
  return vars;
}

export function collectOutcome(runner: Runner, done: Done): Outcome {
  return { done, stdout: runner.stdout(), vars: mainVars(runner.state()), draws: runner.draws() };
}
