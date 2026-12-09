// Opening a program: a problem's under its challenge id, a Playground program's under its id.
// The program is loaded, the first case chosen (which discards any run), and the page opens on
// its first tab with nothing selected. Another program closes every line of `Variables`, and the
// same program opened again keeps them (`pages.md`, Result tab).
import { panelTabs, useEditor } from "./editor";
import { useProgram } from "./program";
import { useRun } from "./run";

export function openProgram(id: string): void {
  const another = useProgram.getState().id !== id;
  useProgram.getState().load(id);
  useRun.getState().selectCase(0);
  const [first] = panelTabs(useProgram.getState().program.challengeId !== undefined);
  useEditor.getState().open(first);
  if (another) useEditor.getState().closeLines();
}
