"use client";

import { type FormEvent, useState } from "react";
import { FormBanner } from "@/components/form-banner";
import { toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useAddLine } from "@/features/portal/api/use-line-mutations";
import { LineFields } from "@/features/portal/components/line-fields";
import { StepHeading } from "@/features/portal/components/step-heading";
import {
  shownErrors,
  usePedidoTarget,
  usePortalPedidoDispatch,
  usePortalPedidoState,
} from "@/features/portal/context/portal-pedido-context";
import {
  bodyOf,
  clientErrors,
  focusFirstInvalid,
  isNotEditable,
  lineFieldErrors,
  type LineField,
} from "@/features/portal/schemas";

const NEW_LINE_ID = "new-line";

export function NewLineForm() {
  const { newLine } = usePortalPedidoState();
  const dispatch = usePortalPedidoDispatch();
  const add = useAddLine(usePedidoTarget());
  const [failure, setFailure] = useState<string | null>(null);
  const errors = shownErrors(newLine, clientErrors(newLine.draft));

  function handleBlur(field: LineField) {
    const leftPlateEmpty = field === "plate_number" && !newLine.draft.plate_number;
    if (!leftPlateEmpty) dispatch({ type: "new/blur", field });
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    dispatch({ type: "new/submit" });
    const invalid = clientErrors(newLine.draft);
    if (Object.keys(invalid).length > 0) return focusFirstInvalid(NEW_LINE_ID, invalid);
    dispatch({ type: "save/status", status: "saving" });
    setFailure(null);
    add.mutate(bodyOf(newLine.draft), {
      onSuccess: () => {
        dispatch({ type: "new/added" });
        dispatch({ type: "save/status", status: "saved" });
        document.getElementById(`${NEW_LINE_ID}-plate_number`)?.focus();
      },
      onError: (error) => {
        dispatch({ type: "save/status", status: "idle" });
        const fields = lineFieldErrors(error.fields);
        if (isNotEditable(error)) return toastError(error.message);
        if (Object.keys(fields).length === 0) return setFailure(error.message);
        dispatch({ type: "new/serverErrors", errors: fields });
        focusFirstInvalid(NEW_LINE_ID, fields);
      },
    });
  }

  return (
    <form noValidate onSubmit={handleSubmit} aria-labelledby="new-line-title" className="flex flex-col gap-5">
      <StepHeading id="new-line-title" step={1}>
        Agrega las placas
      </StepHeading>
      <LineFields
        idPrefix={NEW_LINE_ID}
        draft={newLine.draft}
        errors={errors}
        onChange={(field, value) => dispatch({ type: "new/change", field, value })}
        onBlur={handleBlur}
      />
      {failure && <FormBanner message={failure} />}
      <Button type="submit" loading={add.isPending} className="w-full sm:w-auto sm:self-start">
        {newLine.draft.line_type === "rango" ? "Agregar rango" : "Agregar placa"}
      </Button>
    </form>
  );
}
