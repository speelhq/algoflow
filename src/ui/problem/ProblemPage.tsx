// The Problem page: the top bar, with `Export` and `Import…`, then two parts, the panel and the
// canvas. Its route has opened the problem's program before it draws (`route.ts`).
import { useState } from "react";
import { findChallenge, type Challenge } from "@/challenges";
import { localize, t } from "@/i18n/t";
import type { Program } from "@/lang/types";
import { canEdit, useMode } from "@/store/mode";
import { useProgram } from "@/store/program";
import { ImportButton } from "@/ui/app/ImportButton";
import { exportProgram, openInPlayground, replaceProgram } from "@/ui/editor/programs";
import { Button } from "@/ui/primitives/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/primitives/dialog";
import { useTitle } from "@/ui/hooks/useTitle";
import { DropdownMenuItem } from "@/ui/primitives/dropdown-menu";
import { Canvas } from "./Canvas";
import { Panel } from "./Panel";
import { TopBar } from "./TopBar";
import { usePageKeys } from "./keys";

export function ProblemPage({ id }: { id: string }) {
  const challenge = findChallenge(id);
  return challenge ? <Problem challenge={challenge} /> : null;
}

/**
 * `Export`, with the problem's title as the program's, and `Import…`, which replaces the program
 * and, for a file `migrate()` rejects, says in a dialog that nothing changed.
 */
function ProgramFile({ title }: { title: string }) {
  const [failed, setFailed] = useState(false);
  // Import is an edit: only in build mode.
  const locked = !canEdit(useMode());
  const replaceImported = (program: Program | undefined) => {
    if (program) replaceProgram(program);
    else setFailed(true);
  };
  return (
    <>
      <Button
        variant="outline"
        onClick={() => exportProgram({ ...useProgram.getState().program, title })}
      >
        {t("problem.export")}
      </Button>
      <ImportButton label={t("problem.import")} disabled={locked} onImport={replaceImported} />
      <Dialog open={failed} onOpenChange={setFailed}>
        <DialogContent showCloseButton={false} data-testid="import-failed">
          <DialogHeader>
            <DialogTitle>{t("problem.importFailed")}</DialogTitle>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setFailed(false)}>{t("problem.ok")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Problem({ challenge }: { challenge: Challenge }) {
  const title = localize(challenge.title);
  useTitle(title);
  usePageKeys();

  return (
    <div className="flex h-full flex-col" data-testid="problem-page">
      <TopBar
        back="problems"
        title={<h1 className="truncate font-semibold">{title}</h1>}
        actions={<ProgramFile title={title} />}
        menu={
          <>
            <DropdownMenuItem onClick={() => openInPlayground(title)}>
              {t("problem.openInPlayground")}
            </DropdownMenuItem>
          </>
        }
      />
      <div className="flex min-h-0 flex-1">
        <Panel challenge={challenge} />
        <Canvas challenge={challenge} />
      </div>
    </div>
  );
}
