"use client";

import { useEffect, useRef, useState } from "react";
import { FormBanner } from "@/components/form-banner";
import type { PlateAction } from "@/features/duplicates/api/use-plate-action";
import { DeletePlateDialog } from "@/features/duplicates/components/delete-plate-dialog";
import { MatchSwitcher } from "@/features/duplicates/components/match-switcher";
import { PlateActions } from "@/features/duplicates/components/plate-actions";
import { PlateCard } from "@/features/duplicates/components/plate-card";
import { PlateComparison } from "@/features/duplicates/components/plate-comparison";
import { PlateEditForm } from "@/features/duplicates/components/plate-edit-form";
import { usePlateShortcuts } from "@/features/duplicates/hooks/use-plate-shortcuts";
import type { DuplicatePlate } from "@/features/duplicates/schemas";
import type { ApiError } from "@/lib/api/errors";

type DuplicatePaneProps = {
  plate: DuplicatePlate;
  editing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  act: (action: PlateAction, options?: { onError: () => void }) => void;
  saving: boolean;
  error: ApiError | null;
};

// The open plate (?plate=<id>): its actions, then the plate beside one match,
// or its form. Keyed by id, so each plate starts at its first match.
export function DuplicatePane({ plate, editing, onEdit, onCancelEdit, act, saving, error }: DuplicatePaneProps) {
  const [matchId, setMatchId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(editing);

  // Cancelar goes away with the form: the focus returns to Editar.
  useEffect(() => {
    if (wasEditing.current && !editing) editRef.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  const matches = plate.collisions;
  // By id, so a refetch that adds or drops a match keeps the one on screen.
  const index = Math.max(0, matches.findIndex((item) => item.id === matchId));
  const match = matches[index];

  const resolve = () => act({ type: "resolve", plate });
  const askDelete = () => setDeleting(true);
  usePlateShortcuts({ enabled: !editing && !saving && !deleting, onEdit, onResolve: resolve, onDelete: askDelete });

  return (
    <>
      {!editing && <PlateActions onResolve={resolve} onEdit={onEdit} onDelete={askDelete} saving={saving} editRef={editRef} />}
      {error && !editing && <FormBanner message={error.message} />}
      {matches.length > 1 && <MatchSwitcher index={index} total={matches.length} onChange={(next) => setMatchId(matches[next].id)} />}
      {!match && <p className="text-sm text-foreground">Ninguna otra placa activa tiene este número.</p>}
      {editing ? (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <PlateEditForm
            plate={plate}
            onSubmit={(body) => act({ type: "edit", plate, body })}
            onCancel={onCancelEdit}
            error={error}
            saving={saving}
          />
          {match && <PlateCard title="Coincidencia" plate={match} />}
        </div>
      ) : match ? (
        <PlateComparison plate={plate} match={match} />
      ) : (
        <PlateCard title="Placa marcada" plate={plate} />
      )}
      <DeletePlateDialog
        plate={plate}
        open={deleting}
        onOpenChange={setDeleting}
        // It stays open while deleting; a failure shows in the pane.
        onConfirm={() => act({ type: "delete", plate }, { onError: () => setDeleting(false) })}
        saving={saving}
      />
    </>
  );
}
