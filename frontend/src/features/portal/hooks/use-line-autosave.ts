import { useRef } from "react";
import { toastError } from "@/components/toast";
import { useUpdateLine } from "@/features/portal/api/use-line-mutations";
import { usePortalPedidoDispatch } from "@/features/portal/context/portal-pedido-context";
import { bodyOf, draftOf, isComplete, type LineDraft, lineFieldErrors, type PedidoLine, sameDraft } from "@/features/portal/schemas";
import type { ApiError } from "@/lib/api/errors";
import { formatPlate } from "@/lib/format";

type LineAutosaveOptions = {
  line: PedidoLine;
  isOpen: () => boolean;
  onFailure: (message: string | null) => void;
};

export function useLineAutosave({ line, isOpen, onFailure }: LineAutosaveOptions) {
  const dispatch = usePortalPedidoDispatch();
  const update = useUpdateLine();
  const stored = useRef(draftOf(line));
  const waiting = useRef<LineDraft | null>(null);
  const running = useRef<Promise<boolean> | null>(null);

  function showFailure(error: ApiError) {
    const fields = lineFieldErrors(error.fields);
    const [fieldMessage] = Object.values(fields);
    if (!isOpen()) {
      toastError(`No guardamos el cambio de la placa ${formatPlate(line.plate_number ?? "")}. ${fieldMessage ?? error.message}`);
    } else if (fieldMessage) {
      dispatch({ type: "edit/serverErrors", lineId: line.id, errors: fields });
    } else {
      onFailure(error.message);
    }
  }

  async function sendWaiting(): Promise<boolean> {
    dispatch({ type: "save/status", status: "saving" });
    onFailure(null);
    try {
      while (waiting.current) {
        const draft = waiting.current;
        waiting.current = null;
        if (sameDraft(draft, stored.current)) continue;
        await update.mutateAsync({ lineId: line.id, body: bodyOf(draft) });
        stored.current = draft;
      }
      dispatch({ type: "save/status", status: "saved" });
      return true;
    } catch (error) {
      waiting.current = null;
      dispatch({ type: "save/status", status: "idle" });
      showFailure(error as ApiError);
      return false;
    } finally {
      running.current = null;
    }
  }

  return function save(draft: LineDraft): Promise<boolean> {
    if (!isComplete(draft)) return Promise.resolve(false);
    if (!running.current && sameDraft(draft, stored.current)) return Promise.resolve(true);
    waiting.current = draft;
    running.current ??= sendWaiting();
    return running.current;
  };
}
