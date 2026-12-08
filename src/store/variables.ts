// The lines of `Variables` that the learner opened (`pages.md`, Result tab). An opened line stays
// open across steps, Back, frames, and runs, and opening another program closes every line. Each
// is kept by its routine and its place, so every frame of one function opens alike.
import { create } from "zustand";
import type { Routine } from "@/lang/types";

type VariablesState = {
  /** The opened lines, each as `openKey()` writes it. */
  opened: ReadonlySet<string>;
  /** Opens the line at `place` in frames of `routine`, or closes it when it is open. */
  toggle: (routine: Routine, place: string) => void;
  closeAll: () => void;
};

/** The key of an opened line: its routine and its place (`placeKey()`). */
export function openKey(routine: Routine, place: string): string {
  return `${routine} ${place}`;
}

export const useVariables = create<VariablesState>()((set) => ({
  opened: new Set(),
  toggle(routine, place) {
    set(({ opened }) => {
      const key = openKey(routine, place);
      const next = new Set(opened);
      if (!next.delete(key)) next.add(key);
      return { opened: next };
    });
  },
  closeAll() {
    set({ opened: new Set() });
  },
}));
