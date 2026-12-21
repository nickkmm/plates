"use client";

import { type KeyboardEvent, type Ref, useImperativeHandle, useRef } from "react";
import { toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { LineFields } from "@/features/portal/components/line-fields";
import {
  type EditingState,
  shownErrors,
  usePortalPedidoDispatch,
} from "@/features/portal/context/portal-pedido-context";
import { useLineAutosave } from "@/features/portal/hooks/use-line-autosave";
import { clientErrors, focusFirstInvalid, isComplete, type LineField, type PedidoLine } from "@/features/portal/schemas";

export type EditLineHandle = { finish: () => Promise<boolean> };

type EditLineFormProps = {
  ref?: Ref<EditLineHandle>;
  line: PedidoLine;
  editing: EditingState;
  onFailure: (message: string | null) => void;
};

const MSG_DISCARDED = "No guardamos el último cambio porque le faltaban datos a la placa.";

export function EditLineForm({ ref, line, editing, onFailure }: EditLineFormProps) {
  const dispatch = usePortalPedidoDispatch();
  const form = useRef<HTMLDivElement>(null);
  const { save, pending } = useLineAutosave({ line, isOpen: () => form.current !== null, onFailure });
  const idPrefix = `line-${line.id}`;
  const errors = shownErrors(editing, clientErrors(editing.draft));

  function stop() {
    dispatch({ type: "edit/stop", lineId: line.id });
  }

  async function finish(): Promise<boolean> {
    const outcome = await save(editing.draft);
    if (outcome.saved) {
      stop();
      return true;
    }
    for (const field of Object.keys(outcome.errors) as LineField[]) dispatch({ type: "edit/blur", field });
    focusFirstInvalid(idPrefix, outcome.errors);
    return false;
  }

  useImperativeHandle(ref, () => ({ finish }));

  async function handleEscape() {
    if ((await pending()).saved) stop();
  }

  async function handleClose() {
    if (!isComplete(editing.draft)) {
      toastError(MSG_DISCARDED);
      return stop();
    }
    await finish();
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") void handleEscape();
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      void save(editing.draft);
    }
  }

  return (
    <div ref={form} className="flex flex-col gap-4">
      <LineFields
        idPrefix={idPrefix}
        draft={editing.draft}
        errors={errors}
        onChange={(field, value) => dispatch({ type: "edit/change", field, value })}
        onBlur={(field) => {
          dispatch({ type: "edit/blur", field });
          void save(editing.draft);
        }}
        onKeyDown={handleKeyDown}
      />
      <Button type="button" variant="ghost" className="self-start" onClick={handleClose}>
        Cerrar edición
      </Button>
    </div>
  );
}
