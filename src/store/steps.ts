// A run read one visible step at a time (`interpreter.md`, Steps and batches): one visit of a chart
// node, or one part of a visit that a call splits, with every event of it. The pre-run, Step,
// Seek, and Skip all read through it, so every count of steps agrees.
import { toFlowGraph } from "@/lang/flow";
import type { ChartNodeId, HeapEntry, Program } from "@/lang/types";
import { isDone } from "@/runtime/outcome";
import type { Done, Event, Runner, State } from "@/runtime/types";

/**
 * One visible step: its chart node, its events in order, and whether it starts with its visit,
 * rather than after a call's `call` or `return` that splits the visit.
 */
export type Step = { node: ChartNodeId; events: Event[]; visit: boolean };

export type Steps = { next(): Step | Done };

/** A published state is a copy; values are immutable records, so one level suffices. */
export function copyState({ frames, heap }: State): State {
  const entry = (each: HeapEntry): HeapEntry =>
    each.type === "list"
      ? { type: "list", items: [...each.items] }
      : { type: "dict", entries: new Map(each.entries) };
  return {
    frames: frames.map((frame) => ({ ...frame, vars: new Map(frame.vars) })),
    heap: new Map([...heap].map(([id, each]) => [id, entry(each)])),
  };
}

/** Whether `event` ends its step: a `call` or a `return` of a program's function. */
const isSplit = (event: Event) => event.type === "call" || event.type === "return";

/**
 * Reads `runner` a visible step at a time. A step ends before the next `visit`, which the reader
 * reads ahead and keeps for the next step, or at a `call` or a `return`. The runner changes no state
 * between a visit's last event and the next `visit`, so its own state is the step's.
 */
export function createSteps(runner: Runner, program: Program): Steps {
  let ahead: Event | Done | undefined;
  /** For each frame, the chart node of its visit under way; none before its first visit. */
  const visits: Array<ChartNodeId | undefined> = [undefined];
  return {
    next() {
      const first = ahead ?? runner.next();
      ahead = undefined;
      if (isDone(first)) return first;
      // A step that starts after a `return` goes on with the caller's visit; one that starts
      // after a `call` and holds no visit, because the body is empty, is at the routine's `End`.
      let node = visits.at(-1);
      if (first.type === "visit") node = first.node;
      else if (node === undefined) {
        const routine = runner.state().frames.at(-1)?.routine ?? "main";
        node = toFlowGraph(program, routine).nodes.length - 1;
      }
      const events: Event[] = [];
      for (let event: Event = first; ;) {
        events.push(event);
        if (event.type === "visit") visits[visits.length - 1] = event.node;
        if (event.type === "call") visits.push(undefined);
        if (event.type === "return") visits.pop();
        if (isSplit(event)) break;
        const after = runner.next();
        if (isDone(after) || after.type === "visit") {
          ahead = after;
          break;
        }
        event = after;
      }
      return { node, events, visit: first.type === "visit" };
    },
  };
}
