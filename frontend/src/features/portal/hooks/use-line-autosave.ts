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

type Refusal = { error: ApiError; draft: LineDraft };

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
  const bannerShown = useRef(false);

  function showFailure({ error, draft }: Refusal, fields: FieldErrors) {
    const [fieldMessage] = Object.values(fields);
    if (!isOpen()) {
      toastError(`No guardamos el cambio de la placa ${formatPlate(line.plate_number ?? "")}. ${fieldMessage ?? error.message}`);
    } else if (fieldMessage) {
      dispatch({ type: "edit/refused", lineId: line.id, draft, errors: fields });
    } else {
      bannerShown.current = true;
      onFailure(error.message);
    }
  }

  function clearBanner() {
    if (!bannerShown.current) return;
    bannerShown.current = false;
    onFailure(null);
  }

  async function send(draft: LineDraft): Promise<Refusal | null> {
    if (sameDraft(draft, stored.current)) return null;
    try {
      await update.mutateAsync({ lineId: line.id, body: bodyOf(draft) });
    } catch (error) {
      return { error: error as ApiError, draft };
    }
    stored.current = draft;
    dispatch({ type: "edit/saved", lineId: line.id, draft });
    return null;
  }

  async function sendWaiting(): Promise<SaveOutcome> {
    dispatch({ type: "save/status", status: "saving" });
    onFailure(null);
    let refusal: Refusal | null = null;
    while (waiting.current) {
      const draft = waiting.current;
      waiting.current = null;
      refusal = await send(draft);
    }
    running.current = null;
    dispatch({ type: "save/status", status: refusal ? "idle" : "saved" });
    if (!refusal) return { saved: true };
    const errors = lineFieldErrors(refusal.error.fields);
    showFailure(refusal, errors);
    return { saved: false, errors };
  }

  function pending(): Promise<SaveOutcome> {
    return running.current ?? Promise.resolve({ saved: true });
  }

  function save(draft: LineDraft): Promise<SaveOutcome> {
    const errors = clientErrors(draft);
    if (Object.keys(errors).length > 0) return Promise.resolve({ saved: false, errors });
    if (!running.current && sameDraft(draft, stored.current)) {
      clearBanner();
      return pending();
    }
    waiting.current = draft;
    running.current ??= sendWaiting();
    return running.current;
  }

  return { save, pending };
}
