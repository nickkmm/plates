"use client";

import { PencilIcon, Trash2Icon } from "lucide-react";
import type { Ref } from "react";
import type { ApiError } from "@/lib/api/errors";
import { formatPlate } from "@/lib/format";
import { toastError, toastSuccess } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useAddLine, useDeleteLine } from "@/features/portal/api/use-line-mutations";
import { EditLineForm, type EditLineHandle } from "@/features/portal/components/edit-line-form";
import { LineSummary } from "@/features/portal/components/line-summary";
import { usePortalPedidoDispatch, usePortalPedidoState } from "@/features/portal/context/portal-pedido-context";
import { bodyOf, draftOf, type PedidoLine } from "@/features/portal/schemas";

type LineRowProps = {
  line: PedidoLine;
  editingRef?: Ref<EditLineHandle>;
  onFailure: (message: string | null) => void;
};

export function LineRow({ line, editingRef, onFailure }: LineRowProps) {
  const { editing } = usePortalPedidoState();
  const dispatch = usePortalPedidoDispatch();
  const remove = useDeleteLine();
  const restore = useAddLine();
  const plate = formatPlate(line.plate_number ?? "");

  if (editing?.lineId === line.id) {
    return (
      <li className="border-b border-border px-4 py-4 last:border-b-0">
        <EditLineForm ref={editingRef} line={line} editing={editing} onFailure={onFailure} />
      </li>
    );
  }

  async function handleUndo() {
    try {
      await restore.mutateAsync(bodyOf(draftOf(line)));
    } catch (error) {
      toastError(`No pudimos recuperar la placa ${plate}. ${(error as ApiError).message}`);
    }
  }

  async function handleDelete() {
    try {
      await remove.mutateAsync(line.id);
      toastSuccess(`Eliminamos la placa ${plate}`, { undo: { onUndo: handleUndo } });
    } catch (error) {
      toastError((error as ApiError).message);
    }
  }

  return (
    <li className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 last:border-b-0">
      <LineSummary line={line} />
      <div className="flex shrink-0 gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Editar la placa ${plate}`}
              onClick={() => dispatch({ type: "edit/start", lineId: line.id, draft: draftOf(line) })}
            >
              <PencilIcon aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Editar</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Eliminar la placa ${plate}`}
              loading={remove.isPending}
              onClick={handleDelete}
            >
              {!remove.isPending && <Trash2Icon aria-hidden="true" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Eliminar</TooltipContent>
        </Tooltip>
      </div>
    </li>
  );
}
