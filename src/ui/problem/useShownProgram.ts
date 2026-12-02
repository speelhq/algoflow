// The program that the canvas and the `Python` tab show: the challenge's solution while it is
// shown, else the learner's program (`pages.md`, Panel, Problem tab; Python tab).
import type { Challenge } from "@/challenges";
import type { Program } from "@/lang/types";
import { useMode } from "@/store/mode";
import { useProgram } from "@/store/program";

export type ShownProgram = {
  program: Program;
  /** The program is the challenge's solution, which is read-only. */
  isSolution: boolean;
};

export function useShownProgram(challenge: Challenge | undefined): ShownProgram {
  const mine = useProgram((s) => s.program);
  const isSolution = useMode() === "solution" && challenge !== undefined;
  return { program: isSolution ? challenge.solution : mine, isSolution };
}
