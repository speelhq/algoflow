// `Import…`: a button that picks a file and hands over the program it holds, or undefined when
// `migrate()` rejects it (`language.md`, Storage, Export and import).
import { useRef } from "react";
import type { Program } from "@/lang/types";
import { parseProgramFile } from "@/ui/editor/programs";
import { Button } from "@/ui/primitives/button";

type Props = {
  label: string;
  disabled: boolean;
  onImport: (program: Program | undefined) => void;
};

export function ImportButton({ label, disabled, onImport }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const load = async (picked: File | undefined) => {
    if (picked) onImport(parseProgramFile(await picked.text()));
  };
  return (
    <>
      <Button variant="outline" disabled={disabled} onClick={() => file.current?.click()}>
        {label}
      </Button>
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        className="hidden"
        data-testid="import-file"
        onChange={(event) => {
          void load(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </>
  );
}
