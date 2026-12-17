"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { FormField, describedByOf } from "@/components/form-field";
import { KeyboardHint } from "@/components/keyboard-hint";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { type RejectFormInput, type RejectFormValues, rejectFormSchema } from "@/features/declarations/schemas";

type RejectDialogProps = {
  declarationId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (note: string) => void;
  saving: boolean;
  /** The API's message for the note (400 invalid_fields). */
  noteError?: string;
};

// Rechazar and its dialog, which asks for the reason. Focus starts in the
// reason; Esc or Cancelar returns it to Rechazar. The typed reason stays if
// the dialog is closed or the API refuses it.
export function RejectDialog({ declarationId, open, onOpenChange, onSubmit, saving, noteError }: RejectDialogProps) {
  const id = `reject-note-${declarationId}`;
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<RejectFormInput, unknown, RejectFormValues>({
    resolver: zodResolver(rejectFormSchema),
    mode: "onTouched",
    defaultValues: { note: "" },
  });

  useEffect(() => {
    if (noteError) setError("note", { type: "server", message: noteError });
  }, [noteError, setError]);

  const error = errors.note?.message;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost" disabled={saving} aria-keyshortcuts="r">
          Rechazar
          <span aria-hidden="true">
            <KeyboardHint keys="R" />
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel="Cerrar" aria-describedby={undefined}>
        <DialogTitle className="pr-10 font-semibold">Rechazar la declaración #{declarationId}</DialogTitle>
        <DialogDescription className="sr-only">El motivo queda en la declaración y no se crea nada.</DialogDescription>
        <form noValidate onSubmit={(event) => void handleSubmit((values) => onSubmit(values.note))(event)} className="flex flex-col gap-4">
          <FormField id={id} label="Motivo del rechazo" error={error}>
            <Textarea
              id={id}
              rows={3}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedByOf(id, error)}
              disabled={saving}
              {...register("note")}
            />
          </FormField>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" loading={saving}>
              Rechazar declaración
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
