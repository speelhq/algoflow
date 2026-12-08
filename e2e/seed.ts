// Storage the app reads on load: progress and a program. A stored program puts a finished
// chart on the page in one step; the editing tests build theirs through the editor.
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";

export async function seedProgress(page: Page, entries: Record<string, unknown>): Promise<void> {
  await page.addInitScript((value) => {
    localStorage.setItem("algoflow:progress", value);
  }, JSON.stringify(entries));
}

/** A challenge's solution, as `challenges/<id>.json` holds it. */
export function readSolution(id: string): Record<string, unknown> {
  const file: unknown = JSON.parse(readFileSync(`challenges/${id}.json`, "utf8"));
  const solution = (file as { solution: Record<string, unknown> }).solution;
  return solution;
}

export async function seedProgram(page: Page, id: string, program: unknown): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      localStorage.setItem(key, value);
    },
    [`algoflow:program:${id}`, JSON.stringify(program)] as const,
  );
}

/** Lists Playground programs, each stored with `seedProgram`, under `algoflow:playground`. */
export async function seedPlayground(
  page: Page,
  index: Record<string, { edited: number }>,
): Promise<void> {
  await page.addInitScript((value) => {
    localStorage.setItem("algoflow:playground", value);
  }, JSON.stringify(index));
}

/**
 * A program whose print reads `total`, which a loop's body first assigns: its print carries the
 * diagnostic `E_DECLARE_FIRST`, with a fix, on the chart node `dgn-prnt-001`.
 */
export function createDeclareFirstProgram(): Record<string, unknown> {
  const loop = {
    id: "dgn-loop-001",
    type: "each",
    var: { id: "dgn-lvar-001", type: "var", name: "i" },
    values: {
      id: "dgn-rang-001",
      type: "call",
      fn: "range",
      args: [{ id: "dgn-stop-001", type: "num", value: 3, float: false, raw: "3" }],
    },
    body: [
      {
        id: "dgn-sets-001",
        type: "assign",
        target: { id: "dgn-tgt-0001", type: "var", name: "total" },
        value: { id: "dgn-ivar-001", type: "var", name: "i" },
      },
    ],
  };
  const out = {
    id: "dgn-prnt-001",
    type: "print",
    args: [{ id: "dgn-tvar-001", type: "var", name: "total" }],
  };
  return createStoredProgram([loop, out]);
}

/** A stored program for problem id with main as given (opening the problem restores challengeId and inputs). */
export function createStoredProgram(main: unknown[]): Record<string, unknown> {
  return { version: 2, title: "", inputs: [], classes: [], functions: [], main };
}

/** A bubble sort of `nums ← [3, 1, 2]`: two passes, the inner loop re-entered on each. */
export function createSortProgram(): Record<string, unknown> {
  // A part of a node takes the node's id with its last character replaced, so both ids are 12 long.
  const part = (id: string, mark: string) => `${id.slice(0, -1)}${mark}`;
  const num = (id: string, value: number) => ({
    id,
    type: "num",
    value,
    float: false,
    raw: String(value),
  });
  const nums = (id: string) => ({ id, type: "var", name: "nums" });
  const j = (id: string) => ({ id, type: "var", name: "j" });
  const at = (id: string, index: unknown) => ({
    id,
    type: "index",
    list: nums(part(id, "l")),
    index,
  });
  const next = (id: string) => ({
    id,
    type: "binop",
    op: "+",
    left: j(part(id, "j")),
    right: num(part(id, "n"), 1),
  });
  const swap = {
    id: "srt-swap-001",
    type: "swap",
    a: at("srt-swpa-001", j("srt-swpj-001")),
    b: at("srt-swpb-001", next("srt-swpn-001")),
  };
  const check = {
    id: "srt-ifgt-001",
    type: "if",
    cond: {
      id: "srt-gt00-001",
      type: "binop",
      op: ">",
      left: at("srt-left-001", j("srt-lftj-001")),
      right: at("srt-rght-001", next("srt-rgtn-001")),
    },
    then: [swap],
    else: [],
  };
  const inner = {
    id: "srt-innr-001",
    type: "each",
    var: { id: "srt-jvar-001", type: "var", name: "j" },
    values: {
      id: "srt-jrng-001",
      type: "call",
      fn: "range",
      args: [
        {
          id: "srt-jstp-001",
          type: "binop",
          op: "-",
          left: num("srt-two0-001", 2),
          right: { id: "srt-ivar-002", type: "var", name: "i" },
        },
      ],
    },
    body: [check],
  };
  const outer = {
    id: "srt-outr-001",
    type: "each",
    var: { id: "srt-ivar-001", type: "var", name: "i" },
    values: { id: "srt-irng-001", type: "call", fn: "range", args: [num("srt-two0-002", 2)] },
    body: [inner],
  };
  const start = {
    id: "srt-nums-001",
    type: "assign",
    target: nums("srt-tgt0-001"),
    value: {
      id: "srt-list-001",
      type: "list",
      items: [num("srt-itm0-001", 3), num("srt-itm1-001", 1), num("srt-itm2-001", 2)],
    },
  };
  return { ...createStoredProgram([start, outer]), title: "Sort" };
}
