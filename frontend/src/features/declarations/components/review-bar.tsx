"use client";

import { useId } from "react";
import { KeyboardHint } from "@/components/keyboard-hint";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RejectDialog } from "@/features/declarations/components/reject-dialog";

type ReviewBarProps = {
  declarationId: number;
  note: string;
  onNoteChange: (note: string) => void;
  onApprove: () => void;
  rejectOpen: boolean;
  onRejectOpenChange: (open: boolean) => void;
  onReject: (note: string) => void;
  /** A review is being saved: both buttons wait. */
  saving: boolean;
  rejectNoteError?: string;
};

// The review of a pending declaration: an optional note, Aprobar (A) and
// Rechazar (R), which asks for the reason.
export function ReviewBar({ declarationId, note, onNoteChange, onApprove, rejectOpen, onRejectOpenChange, onReject, saving, rejectNoteError }: ReviewBarProps) {
  const noteId = useId();
  return (
    <section aria-label="Revisión" className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor={noteId}>Nota (opcional)</Label>
        <Textarea id={noteId} rows={2} value={note} disabled={saving} onChange={(event) => onNoteChange(event.target.value)} />
      </div>
      <p className="text-sm text-muted-foreground">
        Al aprobar se crean o enlazan el gestor, los clientes y cada tarjeta de propiedad. Si una tarjeta falla, no se aprueba ninguna.
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        <RejectDialog
          declarationId={declarationId}
          open={rejectOpen}
          onOpenChange={onRejectOpenChange}
          onSubmit={onReject}
          saving={saving}
          noteError={rejectNoteError}
        />
        <Button variant="primary" onClick={onApprove} loading={saving} aria-keyshortcuts="a">
          Aprobar
          <span aria-hidden="true">
            <KeyboardHint keys="A" />
          </span>
        </Button>
      </div>
    </section>
  );
}
