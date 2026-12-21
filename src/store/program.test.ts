// @vitest-environment jsdom
// Opening a problem; history; storage; Playground programs.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Challenge } from "@/challenges/types";
import type { Program } from "@/lang/types";
import { ast } from "@/blocks/testing";
import { isPlaygroundId, PLAYGROUND_STORAGE_KEY, playgroundRows, readIndex } from "./playground";
import {
  createPlaygroundProgram,
  deletePlaygroundProgram,
  createProgram,
  flushSave,
  HISTORY,
  programKey,
  restore,
  SAVE_DELAY,
  storedTitle,
  useProgram,
} from "./program";

const { assign, num, print, v, program } = ast;

const bare: Challenge = {
  id: "bare",
  title: { en: "Bare" },
  difficulty: "easy",
  topics: ["output"],
  description: { en: "" },
  inputs: [{ name: "m", kind: "number" }],
  tests: [],
  hints: [],
  solution: program([assign("x", num(0))]),
};

vi.mock("@/challenges", () => ({
  findChallenge: (id: string | undefined) => [bare].find((challenge) => challenge.id === id),
}));

const readStoredProgram = (id: string): unknown =>
  JSON.parse(localStorage.getItem(programKey(id)) ?? "null");
const withMain = (p: Program, main: Program["main"]): Program => ({ ...p, main });

describe("program store", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    flushSave();
    vi.useRealTimers();
  });

  it("creates an empty main when nothing is stored, with challengeId and inputs set", () => {
    expect(restore("bare")).toEqual({
      ...createProgram(""),
      challengeId: "bare",
      inputs: [{ name: "m", kind: "number" }],
    });
  });

  it("restores the stored program and lets the challenge overwrite challengeId and inputs", () => {
    const saved = {
      ...program([print(v("m"))], { inputs: [{ name: "m", kind: "text" }] }),
      title: "Mine",
    };
    localStorage.setItem(programKey("bare"), JSON.stringify(saved));
    const p = restore("bare");
    expect(p.title).toBe("Mine");
    expect(p.main).toEqual(saved.main);
    expect(p.challengeId).toBe("bare");
    expect(p.inputs).toEqual([{ name: "m", kind: "number" }]);
  });

  it("ignores a stored value that migrate() rejects", () => {
    localStorage.setItem(programKey("bare"), "{not json");
    expect(restore("bare").main).toEqual([]);
    localStorage.setItem(programKey("bare"), JSON.stringify({ version: 1 }));
    expect(restore("bare").main).toEqual([]);
    localStorage.setItem(programKey("bare"), JSON.stringify({ version: 1, main: [{}] }));
    expect(restore("bare").main).toEqual([]);
  });

  it("a Playground program restores without challengeId or inputs", () => {
    const saved = {
      ...program([assign("k", num(2))], { inputs: [{ name: "n", kind: "number" }] }),
      challengeId: "stale",
    };
    localStorage.setItem(programKey("play-abcdefghijkl"), JSON.stringify(saved));
    const p = restore("play-abcdefghijkl");
    expect(p.main).toEqual(saved.main);
    expect(p.challengeId).toBeUndefined();
    expect(p.inputs).toEqual([]);
  });

  it("load() swaps the program and starts an empty history", () => {
    const store = useProgram.getState();
    store.load("bare");
    store.edit(withMain(useProgram.getState().program, [print(num(1))]));
    expect(useProgram.getState().past).toHaveLength(1);
    useProgram.getState().load("bare");
    expect(useProgram.getState()).toMatchObject({ id: "bare", past: [], future: [] });
    expect(useProgram.getState().program.challengeId).toBe("bare");
  });

  it("undo and redo walk the history", () => {
    useProgram.getState().load("bare");
    const opened = useProgram.getState().program;
    const one = withMain(opened, [print(num(1))]);
    const two = withMain(opened, [print(num(2))]);
    useProgram.getState().edit(one);
    useProgram.getState().edit(two);
    useProgram.getState().undo();
    expect(useProgram.getState().program).toBe(one);
    useProgram.getState().undo();
    expect(useProgram.getState().program).toBe(opened);
    useProgram.getState().undo();
    expect(useProgram.getState().program).toBe(opened);
    useProgram.getState().redo();
    useProgram.getState().redo();
    expect(useProgram.getState().program).toBe(two);
    useProgram.getState().undo();
    useProgram.getState().edit(withMain(opened, [print(num(3))]));
    expect(useProgram.getState().future).toEqual([]);
  });

  it("an edit that changes nothing is no history entry", () => {
    useProgram.getState().load("bare");
    useProgram.getState().edit(structuredClone(useProgram.getState().program));
    expect(useProgram.getState().past).toEqual([]);
  });

  it("history keeps the last 100 programs", () => {
    useProgram.getState().load("bare");
    for (let i = 0; i <= HISTORY; i += 1) {
      useProgram.getState().edit(withMain(useProgram.getState().program, [print(num(i))]));
    }
    expect(useProgram.getState().past).toHaveLength(HISTORY);
  });

  it("consecutive changes typed into one field form one entry", () => {
    useProgram.getState().load("bare");
    const opened = useProgram.getState().program;
    useProgram.getState().typeInto(withMain(opened, [print(num(1))]), "node:value");
    useProgram.getState().typeInto(withMain(opened, [print(num(12))]), "node:value");
    useProgram.getState().typeInto(withMain(opened, [print(num(123))]), "node:value");
    expect(useProgram.getState().past).toEqual([opened]);
    useProgram.getState().typeInto(withMain(opened, [print(num(4))]), "other:value");
    expect(useProgram.getState().past).toHaveLength(2);
    useProgram.getState().undo();
    useProgram.getState().undo();
    expect(useProgram.getState().program).toBe(opened);
  });

  it("an edit of no field, an undo, or a redo ends the entry typed into a field", () => {
    useProgram.getState().load("bare");
    const opened = useProgram.getState().program;
    const typeNumber = (n: number) =>
      useProgram.getState().typeInto(withMain(opened, [print(num(n))]), "node:value");
    typeNumber(1);
    useProgram.getState().edit(withMain(opened, [print(num(2)), print(num(2))]));
    typeNumber(3);
    expect(useProgram.getState().past).toHaveLength(3);
    useProgram.getState().undo();
    typeNumber(4);
    expect(useProgram.getState().past).toHaveLength(3);
    useProgram.getState().undo();
    useProgram.getState().redo();
    typeNumber(5);
    expect(useProgram.getState().past).toHaveLength(4);
  });

  it("an edit is saved 500 ms after the last edit, and opening alone saves nothing", () => {
    useProgram.getState().load("bare");
    expect(readStoredProgram("bare")).toBeNull();
    const next = withMain(useProgram.getState().program, [print(num(1))]);
    useProgram.getState().edit(next);
    vi.advanceTimersByTime(SAVE_DELAY - 1);
    expect(readStoredProgram("bare")).toBeNull();
    vi.advanceTimersByTime(1);
    expect(readStoredProgram("bare")).toEqual(next);
  });

  it.each(["blur", "pagehide"])("%s saves at once", (type) => {
    useProgram.getState().load("bare");
    const next = withMain(useProgram.getState().program, [print(num(1))]);
    useProgram.getState().edit(next);
    window.dispatchEvent(new Event(type));
    expect(readStoredProgram("bare")).toEqual(next);
  });

  /** Stores `value` under the key of `id` as another tab would, and sends its `storage` event. */
  const saveElsewhere = (id: string, value: string) => {
    localStorage.setItem(programKey(id), value);
    window.dispatchEvent(new StorageEvent("storage", { key: programKey(id) }));
  };

  it("another tab's save of the open program is loaded with an empty history", () => {
    useProgram.getState().load("bare");
    const opened = useProgram.getState().program;
    useProgram.getState().edit(withMain(opened, [print(num(1))]));
    useProgram.getState().undo();
    const other = withMain(opened, [print(num(2))]);
    saveElsewhere("bare", JSON.stringify(other));
    expect(useProgram.getState()).toMatchObject({ program: other, past: [], future: [] });
    vi.advanceTimersByTime(SAVE_DELAY);
    expect(readStoredProgram("bare")).toEqual(other);
  });

  it("another tab's save of another program, one migrate() rejects, or a removal changes nothing", () => {
    useProgram.getState().load("bare");
    const opened = useProgram.getState().program;
    const next = withMain(opened, [print(num(1))]);
    useProgram.getState().edit(next);
    saveElsewhere("play-abcdefghijkl", JSON.stringify(createProgram("")));
    saveElsewhere("bare", "{not json");
    localStorage.removeItem(programKey("bare"));
    window.dispatchEvent(new StorageEvent("storage", { key: programKey("bare") }));
    expect(useProgram.getState()).toMatchObject({ program: next, past: [opened] });
  });

  it("opening another program saves the pending edit", () => {
    useProgram.getState().load("bare");
    const next = withMain(useProgram.getState().program, [print(num(1))]);
    useProgram.getState().edit(next);
    useProgram.getState().load("play-abcdefghijkl");
    expect(readStoredProgram("bare")).toEqual(next);
  });

  it("a Playground program has a play- id, and its saves are indexed by time", () => {
    vi.setSystemTime(1000);
    const id = createPlaygroundProgram({ ...createProgram("Mine"), challengeId: "bare" });
    expect(isPlaygroundId(id)).toBe(true);
    expect(id).toMatch(/^play-[A-Za-z0-9_-]{12}$/);
    expect(readIndex()).toEqual({ [id]: { edited: 1000 } });
    expect(readStoredProgram(id)).toEqual(createProgram("Mine"));

    useProgram.getState().load(id);
    vi.setSystemTime(5000);
    useProgram.getState().edit({ ...useProgram.getState().program, title: "Renamed" });
    vi.advanceTimersByTime(SAVE_DELAY);
    expect(readIndex()[id]?.edited).toBe(5000 + SAVE_DELAY);
    expect(storedTitle(id)).toBe("Renamed");
    expect(playgroundRows(storedTitle)).toEqual([
      { id, title: "Renamed", edited: 5000 + SAVE_DELAY },
    ]);

    deletePlaygroundProgram(id);
    expect(readIndex()).toEqual({});
    expect(readStoredProgram(id)).toBeNull();
    expect(localStorage.getItem(PLAYGROUND_STORAGE_KEY)).toBe("{}");
  });

  it("rows are ordered by last edit, the latest first", () => {
    localStorage.setItem(
      PLAYGROUND_STORAGE_KEY,
      JSON.stringify({ "play-a": { edited: 1 }, "play-b": { edited: 3 }, "play-c": { edited: 2 } }),
    );
    const rows = playgroundRows((id) => id);
    expect(rows.map((row) => row.id)).toEqual(["play-b", "play-c", "play-a"]);
  });
});
