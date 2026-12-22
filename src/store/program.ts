// The open program, its undo history, and the storage of every program. A problem's program
// is stored under its challenge id, a Playground program under its Playground id, each with
// the time of its last save; a save follows 500 ms after the last edit, or comes at once when
// the window loses focus, the page is hidden, or the learner leaves the program. A program that
// another window saves is loaded when its `storage` event arrives. Only creating a Playground
// program adds its key, and the Playground page lists the Playground program keys that storage
// holds.
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { findChallenge } from "@/challenges";
import { createNodeId } from "@/lang/id";
import { migrate } from "@/lang/migrate";
import { isRecord } from "@/lang/record";
import type { Program } from "@/lang/types";
import { hasStored, readStored, removeStored, storedKeys, writeStored } from "./storage";

export const PROGRAM_STORAGE_PREFIX = "algoflow:program:";
const PLAYGROUND_ID_PREFIX = "play-";
/** Programs kept for undo. */
export const HISTORY = 100;
/** Milliseconds from the last edit to its save. */
export const SAVE_DELAY = 500;

/** `algoflow:program:<challengeId | playground id>`. */
export function programKey(id: string): string {
  return `${PROGRAM_STORAGE_PREFIX}${id}`;
}

export function createProgram(title: string): Program {
  return { version: 1, title, inputs: [], classes: [], functions: [], main: [] };
}

export function isPlaygroundId(id: string): boolean {
  return id.startsWith(PLAYGROUND_ID_PREFIX);
}

/** What a program key holds: the program, and the time of its last save in ms since the epoch. */
type Saved = { program: Program; saved: number };

/** The value under the key of `id`; a value whose program migrate() rejects is ignored. */
function readSaved(id: string): Saved | undefined {
  return readStored(programKey(id), (stored) => {
    if (!isRecord(stored) || typeof stored.saved !== "number") return undefined;
    try {
      return { program: migrate(stored.program), saved: stored.saved };
    } catch {
      return undefined;
    }
  });
}

/** Whether `id` names a Playground program whose key storage holds. */
export function isPlaygroundProgram(id: string): boolean {
  return isPlaygroundId(id) && hasStored(programKey(id));
}

/** A Playground program has no challenge and no inputs. */
function asPlayground(program: Program): Program {
  const { challengeId: _ignored, ...rest } = program;
  return { ...rest, inputs: [] };
}

/**
 * The program to open under `id`, from `stored`: a Playground program without `challengeId` or
 * inputs; a problem's program, else an empty main, with the challenge's `challengeId` and inputs.
 */
function opened(id: string, stored: Program | undefined): Program {
  if (isPlaygroundId(id)) return asPlayground(stored ?? createProgram(""));
  const challenge = findChallenge(id);
  if (!challenge) return createProgram("");
  const base = stored ?? createProgram("");
  return { ...base, challengeId: challenge.id, inputs: structuredClone(challenge.inputs) };
}

/** The program to open under `id`, from storage. */
export function restore(id: string): Program {
  return opened(id, readSaved(id)?.program);
}

// ---------------------------------------------------------------- saving

let pending: { id: string; program: Program } | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Writes `program` under the key of `id`, saved now. */
function write(id: string, program: Program): void {
  writeStored(programKey(id), { program, saved: Date.now() } satisfies Saved);
  if (isPlaygroundId(id)) playgroundChanged();
}

function save(id: string, program: Program): void {
  // Only creating a Playground program adds its key, so a save that comes after another window
  // deleted the program writes nothing rather than undo the delete.
  if (id === "" || (isPlaygroundId(id) && !hasStored(programKey(id)))) return;
  write(id, program);
}

/** Writes the edit waiting for its delay, if any. */
export function flushSave(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
  const due = pending;
  pending = null;
  if (due) save(due.id, due.program);
}

/** Drops the edit waiting for its delay, if it is one of `id`. */
function cancelSave(id: string): void {
  if (pending?.id !== id) return;
  if (timer !== null) clearTimeout(timer);
  timer = null;
  pending = null;
}

function scheduleSave(id: string, program: Program): void {
  if (pending && pending.id !== id) flushSave();
  pending = { id, program };
  if (timer !== null) clearTimeout(timer);
  timer = setTimeout(flushSave, SAVE_DELAY);
}

// ---------------------------------------------------------------- Playground programs

export type PlaygroundRow = { id: string; title: string; saved: number };

const playgroundListeners = new Set<() => void>();
/** Counts the changes to the Playground programs in storage, so that their rows are read again. */
let playgroundChanges = 0;

function playgroundChanged(): void {
  playgroundChanges += 1;
  for (const listener of playgroundListeners) listener();
}

/**
 * Calls `onChange` after each change to the Playground programs in storage, here or in another
 * window, until the function it returns is called.
 */
export function subscribePlayground(onChange: () => void): () => void {
  playgroundListeners.add(onChange);
  return () => playgroundListeners.delete(onChange);
}

/** Stores `program` as a new Playground program at once and returns its id. */
export function createPlaygroundProgram(program: Program): string {
  const id = `${PLAYGROUND_ID_PREFIX}${createNodeId()}`;
  write(id, asPlayground(program));
  return id;
}

/** Removes the key of a Playground program, so that a save still waiting for it writes nothing. */
export function deletePlaygroundProgram(id: string): void {
  removeStored(programKey(id));
  playgroundChanged();
}

/** The rows of the Playground page: each Playground program key in storage, the latest save first. */
export function playgroundRows(): PlaygroundRow[] {
  const prefix = programKey(PLAYGROUND_ID_PREFIX);
  return storedKeys()
    .filter((key) => key.startsWith(prefix))
    .flatMap((key) => {
      const id = key.slice(PROGRAM_STORAGE_PREFIX.length);
      const stored = readSaved(id);
      return stored ? [{ id, title: stored.program.title, saved: stored.saved }] : [];
    })
    .toSorted((a, b) => b.saved - a.saved);
}

/** The rows of the Playground page, read again after each change here or in another window. */
export function usePlaygroundRows(): PlaygroundRow[] {
  useSyncExternalStore(subscribePlayground, () => playgroundChanges);
  return playgroundRows();
}

// ---------------------------------------------------------------- the store

export type ProgramState = {
  program: Program;
  /** The id the program is stored under: a challenge id or a Playground id; "" before any is open. */
  id: string;
  /** Earlier programs, the latest last, and the programs undone, the next to redo last. */
  past: Program[];
  future: Program[];
  /** The field the last change was typed into; null after any other change. */
  lastField: string | null;
  /** Opens the program stored under `id` (the Problem and Playground program routes). */
  load: (id: string) => void;
  /** Loads the stored program with an empty history, because another window saved it. */
  reload: () => void;
  /** Replaces the program as a history entry of its own, saved after the delay. */
  edit: (next: Program) => void;
  /**
   * Replaces the program with `next`, typed into `field`, saved after the delay. It joins the
   * last history entry when the last change was typed into the same field (`language.md`,
   * Edits, History).
   */
  typeInto: (next: Program, field: string) => void;
  undo: () => void;
  redo: () => void;
};

export const useProgram = create<ProgramState>()((set, get) => {
  /** Sets the program and its history, and schedules the save. */
  const replace = (
    program: Program,
    history: Pick<ProgramState, "past" | "future" | "lastField">,
  ) => {
    set({ program, ...history });
    scheduleSave(get().id, program);
  };
  /**
   * Replaces the program with `next`, and makes or joins a history entry. `field` is the field
   * `next` was typed into, or null.
   */
  const commit = (next: Program, field: string | null) => {
    const { program, past, lastField } = get();
    // An edit that changes nothing (a drop where the block already is) is no history entry.
    if (next === program || JSON.stringify(next) === JSON.stringify(program)) return;
    const shouldJoin = field !== null && field === lastField;
    replace(next, {
      past: shouldJoin ? past : [...past, program].slice(-HISTORY),
      future: [],
      lastField: field,
    });
  };
  return {
    program: createProgram(""),
    id: "",
    past: [],
    future: [],
    lastField: null,
    load: (id) => {
      flushSave();
      set({ program: restore(id), id, past: [], future: [], lastField: null });
    },
    reload: () => {
      const { id } = get();
      const stored = readSaved(id)?.program;
      // With no program that migrate() accepts stored, the open program stays (`language.md`,
      // Storage, Where a program is stored).
      if (stored === undefined) return;
      // An edit of this window still waiting would write over the program that replaces it.
      cancelSave(id);
      set({ program: opened(id, stored), past: [], future: [], lastField: null });
    },
    edit: (next) => commit(next, null),
    typeInto: (next, field) => commit(next, field),
    undo: () => {
      const { program, past, future } = get();
      const previous = past[past.length - 1];
      if (!previous) return;
      replace(previous, { past: past.slice(0, -1), future: [...future, program], lastField: null });
    },
    redo: () => {
      const { program, past, future } = get();
      const next = future[future.length - 1];
      if (!next) return;
      replace(next, { past: [...past, program], future: future.slice(0, -1), lastField: null });
    },
  };
});

if (typeof window !== "undefined") {
  window.addEventListener("blur", flushSave);
  window.addEventListener("pagehide", flushSave);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushSave();
  });
  window.addEventListener("storage", ({ key }) => {
    if (key === programKey(useProgram.getState().id)) useProgram.getState().reload();
    // The key is null when the other window cleared storage.
    if (key === null || key.startsWith(programKey(PLAYGROUND_ID_PREFIX))) playgroundChanged();
  });
}
