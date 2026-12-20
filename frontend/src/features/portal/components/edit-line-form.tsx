"use client";

import type { KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { useUpdateLine } from "@/features/portal/api/use-line-mutations";
import { LineFields } from "@/features/portal/components/line-fields";
import {
  type EditingState,
  shownErrors,
  usePortalPedidoDispatch,
} from "@/features/portal/context/portal-pedido-context";
import { bodyOf, clientErrors, isComplete, lineFieldErrors, type PedidoLine, sameLine } from "@/features/portal/schemas";

type EditLineFormProps = {
  line: PedidoLine;
  editing: EditingState;
  onFailure: (message: string | null) => void;
};

export function EditLineForm({ line, editing, onFailure }: EditLineFormProps) {
  const dispatch = usePortalPedidoDispatch();
  const update = useUpdateLine();
  const errors = shownErrors(editing, clientErrors(editing.draft));

  function save() {
    if (!isComplete(editing.draft) || sameLine(editing.draft, line) || update.isPending) return;
    dispatch({ type: "save/status", status: "saving" });
    onFailure(null);
    update.mutate(
      { lineId: line.id, body: bodyOf(editing.draft) },
      {
        onSuccess: () => dispatch({ type: "save/status", status: "saved" }),
        onError: (error) => {
          dispatch({ type: "save/status", status: "idle" });
          const fields = lineFieldErrors(error.fields);
          if (Object.keys(fields).length > 0) dispatch({ type: "edit/serverErrors", errors: fields });
          else onFailure(error.message);
        },
      },
    );
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") dispatch({ type: "edit/stop" });
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      save();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <LineFields
        idPrefix={`line-${line.id}`}
        draft={editing.draft}
        errors={errors}
        onChange={(field, value) => dispatch({ type: "edit/change", field, value })}
        onBlur={(field) => {
          dispatch({ type: "edit/blur", field });
          save();
        }}
        onKeyDown={handleKeyDown}
      />
      <Button type="button" variant="ghost" className="self-start" onClick={() => dispatch({ type: "edit/stop" })}>
        Cerrar edición
      </Button>
    </div>
  );
}
