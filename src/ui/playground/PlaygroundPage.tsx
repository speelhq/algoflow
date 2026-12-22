// The Playground page: under the header a card with `Import…` and `New`, then one row per
// Playground program, the last edited first; `Delete` asks first, in a dialog.
import { useState } from "react";
import { getLocale, t } from "@/i18n/t";
import type { Program } from "@/lang/types";
import {
  createPlaygroundProgram,
  deletePlaygroundProgram,
  createProgram,
  flushSave,
  storedTitle,
} from "@/store/program";
import { playgroundRows, type PlaygroundRow } from "@/store/playground";
import { Header } from "@/ui/app/Header";
import { shownTitle } from "@/ui/editor/programs";
import { ImportButton } from "@/ui/app/ImportButton";
import { navigate, routeHash } from "@/ui/app/route";
import { useTitle } from "@/ui/hooks/useTitle";
import { Button } from "@/ui/primitives/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/primitives/dialog";

/** The rows as stored, after any save still waiting for its delay. */
const rows = () => {
  flushSave();
  return playgroundRows(storedTitle);
};

function formatDateTime(time: number): string {
  return new Intl.DateTimeFormat(getLocale(), { dateStyle: "medium", timeStyle: "short" }).format(
    time,
  );
}

export function PlaygroundPage() {
  useTitle(t("playground.title"));
  const [list, setList] = useState<PlaygroundRow[]>(rows);
  // The row the delete dialog names, kept after it closes so that its title stays while it fades.
  const [doomed, setDoomed] = useState<PlaygroundRow | null>(null);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);

  const openNewProgram = () => {
    const id = createPlaygroundProgram(createProgram(t("playground.untitled")));
    navigate({ page: "program", id });
  };
  const addImported = (program: Program | undefined) => {
    setFailed(program === undefined);
    if (program) navigate({ page: "program", id: createPlaygroundProgram(program) });
  };

  return (
    <div className="flex h-full flex-col">
      <Header current="playground" />
      <main className="flex-1 overflow-y-auto px-6 py-4" data-testid="playground">
        <div className="flex items-center gap-3 rounded-xl border bg-muted/40 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h1 className="font-semibold">{t("playground.title")}</h1>
            <p className="text-sm text-muted-foreground">{t("playground.description")}</p>
          </div>
          <ImportButton label={t("playground.import")} disabled={false} onImport={addImported} />
          <Button onClick={openNewProgram}>{t("playground.new")}</Button>
        </div>
        {failed && (
          <p role="alert" className="mt-3 text-destructive">
            {t("playground.importFailed")}
          </p>
        )}
        {list.length === 0 ? (
          <p className="mt-4 text-muted-foreground">{t("playground.empty")}</p>
        ) : (
          <ul aria-label={t("playground.rows")} className="mt-2" data-testid="playground-rows">
            {list.map((row) => (
              <li
                key={row.id}
                className="grid min-h-11 grid-cols-[1fr_14rem_auto] items-center gap-3 border-b px-3"
                data-testid="playground-row"
              >
                <a
                  href={routeHash({ page: "program", id: row.id })}
                  className="truncate hover:underline"
                >
                  {shownTitle(row.title)}
                </a>
                <span className="text-sm text-muted-foreground">{formatDateTime(row.edited)}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setDoomed(row);
                    setAsking(true);
                  }}
                >
                  {t("playground.delete")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </main>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent showCloseButton={false} data-testid="delete-dialog">
          <DialogHeader>
            <DialogTitle>
              {t("playground.deleteTitle", { title: shownTitle(doomed?.title ?? "") })}
            </DialogTitle>
            <DialogDescription>{t("playground.deleteText")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAsking(false)}>
              {t("playground.cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (doomed) deletePlaygroundProgram(doomed.id);
                setAsking(false);
                setList(rows());
              }}
            >
              {t("playground.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
