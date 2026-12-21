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

/**
 * The main-level variables among `names` that the run holds, as Data: every one for the judge, and
 * the expected ones for the `Result` rows, which convert no other value at each step.
 */
export function mainVars(state: State, names: Iterable<Name>): Record<Name, Data> {
  const main = state.frames[0]?.vars;
  const vars: Record<Name, Data> = {};
  for (const name of names) {
    const value = main?.get(name);
    if (value !== undefined) vars[name] = toData(value, state.heap);
  }
  return vars;
}

export function collectOutcome(runner: Runner, done: Done): Outcome {
  const state = runner.state();
  const names = state.frames[0]?.vars.keys() ?? [];
  return { done, stdout: runner.stdout(), vars: mainVars(state, names), draws: runner.draws() };
}
