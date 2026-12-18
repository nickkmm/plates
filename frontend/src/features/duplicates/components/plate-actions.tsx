import type { Ref } from "react";
import { KeyboardHint } from "@/components/keyboard-hint";
import { Button } from "@/components/ui/button";

type PlateActionsProps = {
  onResolve: () => void;
  onEdit: () => void;
  onDelete: () => void;
  /** A change is being saved: the three wait. */
  saving: boolean;
  editRef?: Ref<HTMLButtonElement>;
};

function Key({ children }: { children: string }) {
  return (
    <span aria-hidden="true">
      <KeyboardHint keys={children} />
    </span>
  );
}

// What can be done with the open plate, each with its key.
export function PlateActions({ onResolve, onEdit, onDelete, saving, editRef }: PlateActionsProps) {
  return (
    <div role="group" aria-label="Acciones de la placa" className="flex flex-wrap gap-2">
      <Button variant="primary" onClick={onResolve} disabled={saving} aria-keyshortcuts="N">
        No es duplicado
        <Key>N</Key>
      </Button>
      <Button ref={editRef} variant="ghost" onClick={onEdit} disabled={saving} aria-keyshortcuts="E">
        Editar
        <Key>E</Key>
      </Button>
      <Button variant="ghost" className="text-danger" onClick={onDelete} disabled={saving} aria-keyshortcuts="Delete">
        Eliminar
        <Key>Supr</Key>
      </Button>
    </div>
  );
}
