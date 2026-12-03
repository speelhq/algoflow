// The one batch loop of the stores: work that may not end (a run of the learner's program) is
// done a batch of events at a time, with `setTimeout(0)` between batches so the tab stays live.

/** Events per batch (`interpreter.md`, Driver, Steps and batches). */
export const BATCH = 20_000;

/** What one call of a step did: read this many events, or finished the work. */
export type Work = number | "finished";

function sleep(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Calls `step` until it finishes, `BATCH` events at a time, because a visible step holds as many
 * events as its visit makes; a call counts at least one event, so a batch of calls that read none
 * still ends. After each batch that did not finish, calls `between` and waits for the next turn of
 * the event loop. Resolves true when `step` finished, false when `stale()` holds after a wait or
 * once it finished (another action took over, also one made right after the call, before the work
 * could resume).
 */
export async function runInBatches(
  step: () => Work,
  between: () => void,
  stale: () => boolean,
): Promise<boolean> {
  for (;;) {
    for (let events = 0; events < BATCH;) {
      const work = step();
      if (work === "finished") {
        await Promise.resolve();
        return !stale();
      }
      events += Math.max(1, work);
    }
    between();
    await sleep();
    if (stale()) return false;
  }
}
