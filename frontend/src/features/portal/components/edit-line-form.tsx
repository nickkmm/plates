"use client";

import { type KeyboardEvent, useRef } from "react";
import { toastError } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { LineFields } from "@/features/portal/components/line-fields";
import {
  type EditingState,
  shownErrors,
  usePortalPedidoDispatch,
} from "@/features/portal/context/portal-pedido-context";
import { useLineAutosave } from "@/features/portal/hooks/use-line-autosave";
import { clientErrors, isComplete, type PedidoLine } from "@/features/portal/schemas";

type EditLineFormProps = {
  line: PedidoLine;
  editing: EditingState;
  onFailure: (message: string | null) => void;
};

const MSG_DISCARDED = "No guardamos el último cambio porque le faltaban datos a la placa.";

export function EditLineForm({ line, editing, onFailure }: EditLineFormProps) {
  const dispatch = usePortalPedidoDispatch();
  const form = useRef<HTMLDivElement>(null);
  const save = useLineAutosave({ line, isOpen: () => form.current !== null, onFailure });
  const errors = shownErrors(editing, clientErrors(editing.draft));

  function stop() {
    dispatch({ type: "edit/stop", lineId: line.id });
  }

  async function handleClose() {
    if (!isComplete(editing.draft)) {
      toastError(MSG_DISCARDED);
      return stop();
    }
    if (await save(editing.draft)) stop();
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") stop();
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      void save(editing.draft);
    }
  }

  return (
    <div ref={form} className="flex flex-col gap-4">
      <LineFields
        idPrefix={`line-${line.id}`}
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
