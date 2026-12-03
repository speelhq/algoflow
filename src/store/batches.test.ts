// Work goes in batches of `BATCH` events with setTimeout(0) between them.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BATCH, runInBatches } from "./batches";

describe("runInBatches", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("a batch is 20,000 events", () => {
    expect(BATCH).toBe(20_000);
  });

  it("calls a step of one event BATCH times per batch, with a timer and `between` after each unfinished one", async () => {
    let calls = 0;
    const between = vi.fn();
    const done = runInBatches(
      () => ((calls += 1) === BATCH * 2 + 5 ? "finished" : 1),
      between,
      () => false,
    );
    expect(calls).toBe(BATCH);
    expect(between).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(await done).toBe(true);
    expect(calls).toBe(BATCH * 2 + 5);
    expect(between).toHaveBeenCalledTimes(2);
  });

  it("counts the events each call read, and at least one for a call that read none", async () => {
    let calls = 0;
    const between = vi.fn();
    const done = runInBatches(
      () => {
        calls += 1;
        if (calls === 4 + BATCH) return "finished";
        return calls <= 4 ? 5_000 : 0;
      },
      between,
      () => false,
    );
    expect(calls).toBe(4);
    expect(between).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(await done).toBe(true);
    expect(calls).toBe(4 + BATCH);
  });

  it("gives up when the work is stale once it finished, also before any wait", async () => {
    let stale = false;
    const done = runInBatches(
      () => "finished" as const,
      () => {},
      () => stale,
    );
    stale = true;
    expect(await done).toBe(false);
  });

  it("gives up after a wait once the work is stale", async () => {
    let stale = false;
    const done = runInBatches(
      () => 1,
      () => {},
      () => stale,
    );
    stale = true;
    await vi.advanceTimersByTimeAsync(0);
    expect(await done).toBe(false);
  });
});
