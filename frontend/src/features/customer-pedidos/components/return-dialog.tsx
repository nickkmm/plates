"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { FormBanner } from "@/components/form-banner";
import { describedByOf, FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { returnFormSchema, type ReturnFormValues } from "@/features/customer-pedidos/schemas";
import type { ApiError } from "@/lib/api/errors";

type ReturnDialogProps = {
  pedidoNumber: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (note: string) => void;
  onEdit: () => void;
  saving: boolean;
  error: Pick<ApiError, "message" | "fields"> | null;
  focusAfterReturn: () => void;
};

const NOTE_ID = "return-note";

export function ReturnDialog({
  pedidoNumber, open, onOpenChange, onSubmit, onEdit, saving, error, focusAfterReturn,
}: ReturnDialogProps) {
  const submitted = useRef(false);
  const { register, handleSubmit, clearErrors, formState } = useForm<ReturnFormValues>({
    resolver: zodResolver(returnFormSchema),
    mode: "onTouched",
    defaultValues: { return_note: "" },
  });
  const noteError = formState.errors.return_note?.message ?? error?.fields?.return_note;

  function changeOpen(next: boolean) {
    if (saving) return;
    submitted.current = false;
    if (next) clearErrors();
    onOpenChange(next);
  }

  function submit({ return_note }: ReturnFormValues) {
    submitted.current = true;
    onSubmit(return_note);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost">Devolver para corregir</Button>
      </DialogTrigger>
      <DialogContent
        closeLabel="Cerrar"
        onCloseAutoFocus={(event) => {
          if (!submitted.current) return;
          event.preventDefault();
          focusAfterReturn();
        }}
      >
        <DialogTitle className="pr-10 font-semibold">Devolver el pedido {pedidoNumber}</DialogTitle>
        <DialogDescription>El cliente verá la nota en su portal y podrá corregir el pedido.</DialogDescription>
        <form noValidate onSubmit={(event) => void handleSubmit(submit)(event)} className="flex flex-col gap-4">
          {error && !noteError && <FormBanner message={error.message} />}
          <FormField id={NOTE_ID} label="Qué debe corregir" error={noteError}>
            <Textarea
              id={NOTE_ID}
              rows={4}
              aria-required="true"
              aria-invalid={noteError ? true : undefined}
              aria-describedby={describedByOf(NOTE_ID, noteError)}
              disabled={saving}
              {...register("return_note", { onChange: onEdit })}
            />
          </FormField>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={saving}>
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" loading={saving}>
              Devolver pedido
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
