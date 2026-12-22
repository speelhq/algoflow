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

/**
 * Max of three with `largest ← a` alone: Wrong Answer, right only in the cases where `a` is the
 * largest, its four cases one to a line in the default panel.
 */
export function createFirstIsLargestProgram(): Record<string, unknown> {
  const solution = readSolution("max-of-three");
  return { ...solution, main: (solution.main as unknown[]).slice(0, 1) };
}

/** A stored program for problem id with main as given (opening the problem restores challengeId and inputs). */
export function createStoredProgram(main: unknown[]): Record<string, unknown> {
  return { version: 2, title: "", inputs: [], classes: [], functions: [], main };
}

/** An int literal of a stored program. */
export function createNum(id: string, value: number): Record<string, unknown> {
  return { id, type: "num", value, float: false, raw: String(value) };
}

/**
 * A program that bubble-sorts `[3, 1, 2]` with `swap` and prints the list: `nums`, `n`, and the
 * loops' variables `i` and `j`. Its swap is the chart node `bbl-swap-001`.
 */
export function createBubbleSortProgram(): Record<string, unknown> {
  const variable = (id: string, name: string) => ({ id, type: "var", name });
  const item = (id: string, index: Record<string, unknown>) => ({
    id,
    type: "index",
    list: variable(`${id.slice(0, 9)}l01`, "nums"),
    index,
  });
  const plusOne = (id: string) => ({
    id,
    type: "binop",
    op: "+",
    left: variable(`${id.slice(0, 9)}j01`, "j"),
    right: createNum(`${id.slice(0, 9)}101`, 1),
  });
  const swap = {
    id: "bbl-swap-001",
    type: "swap",
    a: item("bbl-swpa-001", variable("bbl-swpa-002", "j")),
    b: item("bbl-swpb-001", plusOne("bbl-swpb-002")),
  };
  const compare = {
    id: "bbl-ifgt-001",
    type: "if",
    cond: {
      id: "bbl-gtgt-001",
      type: "binop",
      op: ">",
      left: item("bbl-cmpa-001", variable("bbl-cmpa-002", "j")),
      right: item("bbl-cmpb-001", plusOne("bbl-cmpb-002")),
    },
    then: [swap],
    else: [],
  };
  const inner = {
    id: "bbl-loop-002",
    type: "each",
    var: variable("bbl-jvar-001", "j"),
    values: {
      id: "bbl-rngj-001",
      type: "call",
      fn: "range",
      args: [
        {
          id: "bbl-subj-001",
          type: "binop",
          op: "-",
          left: {
            id: "bbl-subj-002",
            type: "binop",
            op: "-",
            left: variable("bbl-subj-003", "n"),
            right: createNum("bbl-subj-004", 1),
          },
          right: variable("bbl-subj-005", "i"),
        },
      ],
    },
    body: [compare],
  };
  const outer = {
    id: "bbl-loop-001",
    type: "each",
    var: variable("bbl-ivar-001", "i"),
    values: {
      id: "bbl-rngi-001",
      type: "call",
      fn: "range",
      args: [
        {
          id: "bbl-subi-001",
          type: "binop",
          op: "-",
          left: variable("bbl-subi-002", "n"),
          right: createNum("bbl-subi-003", 1),
        },
      ],
    },
    body: [inner],
  };
  const nums = {
    id: "bbl-nums-001",
    type: "assign",
    target: variable("bbl-nums-002", "nums"),
    value: {
      id: "bbl-nums-003",
      type: "list",
      items: [
        createNum("bbl-nums-004", 3),
        createNum("bbl-nums-005", 1),
        createNum("bbl-nums-006", 2),
      ],
    },
  };
  const n = {
    id: "bbl-size-001",
    type: "assign",
    target: variable("bbl-size-002", "n"),
    value: {
      id: "bbl-size-003",
      type: "call",
      fn: "len",
      args: [variable("bbl-size-004", "nums")],
    },
  };
  const out = { id: "bbl-prnt-001", type: "print", args: [variable("bbl-prnt-002", "nums")] };
  return createStoredProgram([nums, n, outer, out]);
}
