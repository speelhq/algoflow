// @vitest-environment jsdom
// Opening a problem; history; storage; Playground programs.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Challenge } from "@/challenges/types";
import type { Program } from "@/lang/types";
import { ast } from "@/blocks/testing";
import {
  createPlaygroundProgram,
  deletePlaygroundProgram,
  createProgram,
  flushSave,
  HISTORY,
  isPlaygroundId,
  playgroundRows,
  programKey,
  restore,
  SAVE_DELAY,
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

/** The value under the key of `id`, as stored, or null. */
const readStoredValue = (id: string): { program: unknown; saved: unknown } | null =>
  JSON.parse(localStorage.getItem(programKey(id)) ?? "null");
const readStoredProgram = (id: string): unknown => readStoredValue(id)?.program ?? null;
/** Stores `stored` as the program under the key of `id`, saved at `saved`. */
const storeProgram = (id: string, stored: unknown, saved: number) =>
  localStorage.setItem(programKey(id), JSON.stringify({ program: stored, saved }));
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
    storeProgram("bare", saved, 0);
    const p = restore("bare");
    expect(p.title).toBe("Mine");
    expect(p.main).toEqual(saved.main);
    expect(p.challengeId).toBe("bare");
    expect(p.inputs).toEqual([{ name: "m", kind: "number" }]);
  });

  it("ignores a stored value that migrate() rejects, or that holds no time of its save", () => {
    localStorage.setItem(programKey("bare"), "{not json");
    expect(restore("bare").main).toEqual([]);
    storeProgram("bare", { version: 1 }, 0);
    expect(restore("bare").main).toEqual([]);
    storeProgram("bare", { version: 1, main: [{}] }, 0);
    expect(restore("bare").main).toEqual([]);
    const saved = program([print(v("m"))]);
    localStorage.setItem(programKey("bare"), JSON.stringify(saved));
    expect(restore("bare").main).toEqual([]);
    localStorage.setItem(programKey("bare"), JSON.stringify({ program: saved }));
    expect(restore("bare").main).toEqual([]);
  });

  it("a Playground program restores without challengeId or inputs", () => {
    const saved = {
      ...program([assign("k", num(2))], { inputs: [{ name: "n", kind: "number" }] }),
      challengeId: "stale",
    };
    storeProgram("play-abcdefghijkl", saved, 0);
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

  it("visibilitychange saves at once when the page becomes hidden", () => {
    useProgram.getState().load("bare");
    const next = withMain(useProgram.getState().program, [print(num(1))]);
    useProgram.getState().edit(next);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(readStoredProgram("bare")).toBeNull();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    vi.restoreAllMocks();
    expect(readStoredProgram("bare")).toEqual(next);
  });

  /** Stores `value` under the key of `id` as another window would, and sends its `storage` event. */
  const saveElsewhere = (id: string, value: string) => {
    localStorage.setItem(programKey(id), value);
    window.dispatchEvent(new StorageEvent("storage", { key: programKey(id) }));
  };

  it("another window's save of the open program is loaded with an empty history", () => {
    useProgram.getState().load("bare");
    const opened = useProgram.getState().program;
    useProgram.getState().edit(withMain(opened, [print(num(1))]));
    useProgram.getState().undo();
    const other = withMain(opened, [print(num(2))]);
    saveElsewhere("bare", JSON.stringify({ program: other, saved: 1 }));
    expect(useProgram.getState()).toMatchObject({ program: other, past: [], future: [] });
    vi.advanceTimersByTime(SAVE_DELAY);
    expect(readStoredProgram("bare")).toEqual(other);
  });

  it("another window's save of another program, one migrate() rejects, or a removal changes nothing", () => {
    useProgram.getState().load("bare");
    const opened = useProgram.getState().program;
    const next = withMain(opened, [print(num(1))]);
    useProgram.getState().edit(next);
    saveElsewhere("play-abcdefghijkl", JSON.stringify({ program: createProgram(""), saved: 1 }));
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

  it("a Playground program has a play- id, and its key holds it with the time of its last save", () => {
    vi.setSystemTime(1000);
    const id = createPlaygroundProgram({ ...createProgram("Mine"), challengeId: "bare" });
    expect(isPlaygroundId(id)).toBe(true);
    expect(id).toMatch(/^play-[A-Za-z0-9_-]{12}$/);
    expect(readStoredValue(id)).toEqual({ program: createProgram("Mine"), saved: 1000 });

    useProgram.getState().load(id);
    vi.setSystemTime(5000);
    useProgram.getState().edit({ ...useProgram.getState().program, title: "Renamed" });
    vi.advanceTimersByTime(SAVE_DELAY);
    expect(playgroundRows()).toEqual([{ id, title: "Renamed", saved: 5000 + SAVE_DELAY }]);

    deletePlaygroundProgram(id);
    expect(playgroundRows()).toEqual([]);
    expect(localStorage.length).toBe(0);
  });

  it("a save of a Playground program writes only while its key exists", () => {
    const id = createPlaygroundProgram(createProgram("Doomed"));
    useProgram.getState().load(id);
    const opened = useProgram.getState().program;
    useProgram.getState().edit({ ...opened, title: "Doomed!" });
    localStorage.removeItem(programKey(id));
    vi.advanceTimersByTime(SAVE_DELAY);
    expect(localStorage.getItem(programKey(id))).toBeNull();

    useProgram.getState().load("play-abcdefghijkl");
    useProgram.getState().edit(withMain(useProgram.getState().program, [print(num(1))]));
    flushSave();
    expect(localStorage.getItem(programKey("play-abcdefghijkl"))).toBeNull();
  });

  it("another window's delete of the open Playground program keeps it open and writes nothing", () => {
    const id = createPlaygroundProgram(createProgram("Doomed"));
    useProgram.getState().load(id);
    const opened = useProgram.getState().program;
    const next = { ...opened, title: "Doomed!" };
    useProgram.getState().edit(next);
    localStorage.removeItem(programKey(id));
    window.dispatchEvent(new StorageEvent("storage", { key: programKey(id) }));
    expect(useProgram.getState()).toMatchObject({ program: next, past: [opened] });
    window.dispatchEvent(new Event("blur"));
    expect(localStorage.getItem(programKey(id))).toBeNull();
  });

  it("rows are the Playground program keys that storage holds, the latest save first", () => {
    storeProgram("play-a", createProgram("A"), 1);
    storeProgram("play-b", createProgram("B"), 3);
    storeProgram("play-c", createProgram("C"), 2);
    storeProgram("bare", createProgram("Bare"), 4);
    localStorage.setItem(programKey("play-d"), "{not json");
    expect(playgroundRows()).toEqual([
      { id: "play-b", title: "B", saved: 3 },
      { id: "play-c", title: "C", saved: 2 },
      { id: "play-a", title: "A", saved: 1 },
    ]);
  });
});
