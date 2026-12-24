"use client";

import { type FormEvent, type KeyboardEvent, useState } from "react";
import { flushSync } from "react-dom";
import { FormBanner } from "@/components/form-banner";
import { toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useUpdateLine } from "@/features/portal/api/use-line-mutations";
import { LineFields } from "@/features/portal/components/line-fields";
import {
  type EditingState,
  shownErrors,
  usePedidoTarget,
  usePortalPedidoDispatch,
} from "@/features/portal/context/portal-pedido-context";
import {
  bodyOf,
  clientErrors,
  focusEditButton,
  focusFirstInvalid,
  isGone,
  isNotEditable,
  lineFieldErrors,
  type PedidoLine,
  sameDraft,
  saveButtonId,
} from "@/features/portal/schemas";
import { countCardPhotos } from "@/lib/card-photos";
import { formatPlate } from "@/lib/format";

type EditLineFormProps = { line: PedidoLine; editing: EditingState };

function photosNotice(line: PedidoLine, { draft, stored }: EditingState): string | null {
  if (countCardPhotos(line.photos) === 0) return null;
  if (draft.line_type === "rango") return "Al guardar como rango se borran las fotos de la tarjeta.";
  const samePlate = draft.plate_number.trim() === stored.plate_number.trim();
  return samePlate ? null : "Las fotos de la tarjeta se conservan. Revisa que sean de la placa nueva.";
}

export function EditLineForm({ line, editing }: EditLineFormProps) {
  const dispatch = usePortalPedidoDispatch();
  const update = useUpdateLine(usePedidoTarget());
  const [failure, setFailure] = useState<string | null>(null);
  const idPrefix = `line-${line.id}`;
  const errors = shownErrors(editing, clientErrors(editing.draft));

  function close() {
    flushSync(() => dispatch({ type: "edit/stop", lineId: line.id }));
    focusEditButton(line.id);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (update.isPending) return;
    dispatch({ type: "edit/submit" });
    const invalid = clientErrors(editing.draft);
    if (Object.keys(invalid).length > 0) return focusFirstInvalid(idPrefix, invalid);
    if (sameDraft(editing.draft, editing.stored)) return close();
    setFailure(null);
    dispatch({ type: "save/status", status: "saving" });
    update.mutate(
      { lineId: line.id, body: bodyOf(editing.draft) },
      {
        onSuccess: () => {
          dispatch({ type: "save/status", status: "saved" });
          close();
        },
        onError: (error) => {
          dispatch({ type: "save/status", status: "idle" });
          const fields = lineFieldErrors(error.fields);
          if (isNotEditable(error)) return toastError(error.message);
          if (isGone(error)) {
            dispatch({ type: "edit/stop", lineId: line.id });
            return toastError(`La placa ${formatPlate(line.plate_number ?? "")} ya no está en el pedido.`);
          }
          if (Object.keys(fields).length === 0) return setFailure(error.message);
          dispatch({ type: "edit/serverErrors", errors: fields });
          focusFirstInvalid(idPrefix, fields);
        },
      },
    );
  }

  function handleKeyDown(event: KeyboardEvent) {
    const cameFromOpenList = !event.currentTarget.contains(event.target as Node);
    if (event.key === "Escape" && !event.defaultPrevented && !cameFromOpenList && !update.isPending) close();
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-label={`Editar la placa ${formatPlate(line.plate_number ?? "")}`}
      className="flex flex-col gap-5"
    >
      <LineFields
        idPrefix={idPrefix}
        draft={editing.draft}
        errors={errors}
        onChange={(field, value) => {
          if (!update.isPending) dispatch({ type: "edit/change", field, value });
        }}
        onBlur={(field) => dispatch({ type: "edit/blur", field })}
        onKeyDown={handleKeyDown}
      />
      <p aria-live="polite" className="text-sm leading-normal text-warning empty:hidden">
        {photosNotice(line, editing)}
      </p>
      {failure && <FormBanner message={failure} />}
      <div className="flex flex-wrap gap-2">
        <Button id={saveButtonId(line.id)} type="submit" loading={update.isPending}>
          Guardar cambios
        </Button>
        <Button type="button" variant="ghost" onClick={close} disabled={update.isPending}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
