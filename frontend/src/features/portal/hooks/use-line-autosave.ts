import { useRef } from "react";
import { toastError } from "@/components/toast";
import { useUpdateLine } from "@/features/portal/api/use-line-mutations";
import { usePortalPedidoDispatch } from "@/features/portal/context/portal-pedido-context";
import {
  bodyOf,
  clientErrors,
  draftOf,
  type FieldErrors,
  type LineDraft,
  lineFieldErrors,
  type PedidoLine,
  sameDraft,
} from "@/features/portal/schemas";
import type { ApiError } from "@/lib/api/errors";
import { formatPlate } from "@/lib/format";

export type SaveOutcome = { saved: true } | { saved: false; errors: FieldErrors };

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
  const running = useRef<Promise<SaveOutcome> | null>(null);

  function showFailure(error: ApiError, fields: FieldErrors) {
    const [fieldMessage] = Object.values(fields);
    if (!isOpen()) {
      toastError(`No guardamos el cambio de la placa ${formatPlate(line.plate_number ?? "")}. ${fieldMessage ?? error.message}`);
    } else if (fieldMessage) {
      dispatch({ type: "edit/serverErrors", lineId: line.id, errors: fields });
    } else {
      onFailure(error.message);
    }
  }

  async function sendWaiting(): Promise<SaveOutcome> {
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
      return { saved: true };
    } catch (error) {
      waiting.current = null;
      dispatch({ type: "save/status", status: "idle" });
      const errors = lineFieldErrors((error as ApiError).fields);
      showFailure(error as ApiError, errors);
      return { saved: false, errors };
    } finally {
      running.current = null;
    }
  }

  function pending(): Promise<SaveOutcome> {
    return running.current ?? Promise.resolve({ saved: true });
  }

  function save(draft: LineDraft): Promise<SaveOutcome> {
    const errors = clientErrors(draft);
    if (Object.keys(errors).length > 0) return Promise.resolve({ saved: false, errors });
    if (!running.current && sameDraft(draft, stored.current)) return pending();
    waiting.current = draft;
    running.current ??= sendWaiting();
    return running.current;
  }

  return { save, pending };
}
