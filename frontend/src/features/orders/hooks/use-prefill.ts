import { useQueryState } from "nuqs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDraftFromDeclaration, useDraftFromFile } from "@/features/orders/api/use-order-drafts";
import { useDraftActions } from "@/features/orders/context/order-draft-context";
import { useSaveActions } from "@/features/orders/context/order-save-context";
import { type LoadedDraft, draftFromApi } from "@/features/orders/draft-from-api";
import { isBlankDraft } from "@/features/orders/draft-schema";
import { DECLARATION_NOT_FOUND } from "@/features/orders/order-banner";
import { declarationUnusableSchema } from "@/features/orders/schemas";
import { ApiError, UNEXPECTED_MESSAGE } from "@/lib/api/errors";

/** Flask's request limit: a bigger file never reaches the API. */
export const MAX_FILE_BYTES = 12 * 1024 * 1024;
export const FILE_TOO_BIG = "El archivo pesa más de 12 MB. Sube uno más liviano.";
/** A pedido file: PDF or Excel. */
export const PEDIDO_ACCEPT = ["application/pdf", ".pdf", ".xlsx"];

/** A draft that was read and waits for the person to replace what they typed. */
export type PendingDraft = LoadedDraft & { declarationId: number | null };

export type PrefillState = {
  /** What is being read: the zone and the save wait meanwhile. */
  reading: "file" | "declaration" | null;
  /** Why the last file couldn't be read, shown next to the zone. */
  fileError: string | null;
  pending: PendingDraft | null;
};

export type PrefillActions = {
  loadFile: (file: File) => void;
  /** Reads the declaration of the URL again after a network failure. */
  retryDeclaration: () => void;
  confirmPending: () => void;
  cancelPending: () => void;
};

export const asApiError = (error: unknown) =>
  error instanceof ApiError ? error : new ApiError(0, "unexpected_response", UNEXPECTED_MESSAGE);

// The id of ?declaration_id=, or null when it isn't a whole number from 1.
function declarationIdOf(param: string): number | null {
  return /^\d+$/.test(param) && Number(param) > 0 ? Number(param) : null;
}

// Fills the form from a pedido file or from ?declaration_id=: the source is
// read first, and replacing what was typed is asked only then. Once the
// declaration of the URL is settled (applied, cancelled or refused) it leaves
// the URL, so a reload never overwrites the edits; a failed request keeps it.
export function usePrefill(): { state: PrefillState; actions: PrefillActions } {
  const { dispatch, getDraft } = useDraftActions();
  const { showBanner } = useSaveActions();
  const fromFile = useDraftFromFile().mutateAsync;
  const fromDeclaration = useDraftFromDeclaration().mutateAsync;
  const [declarationParam, setDeclarationParam] = useQueryState("declaration_id", { history: "replace" });
  const [state, setState] = useState<PrefillState>({ reading: null, fileError: null, pending: null });
  const reading = useRef(false);
  const started = useRef<string | null>(null);

  const forgetParam = useCallback(() => void setDeclarationParam(null), [setDeclarationParam]);

  const apply = useCallback(
    ({ draft, notices, unplaced, declarationId }: PendingDraft) => {
      dispatch({ type: "load", draft, notices });
      setState((current) => ({ ...current, pending: null }));
      if (declarationId !== null) forgetParam();
      showBanner({ kind: "loaded", declarationId, notices: unplaced });
    },
    [dispatch, forgetParam, showBanner],
  );

  // Asks before replacing a draft that has anything in it.
  const offer = useCallback(
    (loaded: PendingDraft) => {
      if (isBlankDraft(getDraft())) apply(loaded);
      else setState((current) => ({ ...current, pending: loaded }));
    },
    [apply, getDraft],
  );

  const begin = useCallback((what: "file" | "declaration") => {
    if (reading.current) return false;
    reading.current = true;
    setState({ reading: what, fileError: null, pending: null });
    return true;
  }, []);

  const end = useCallback((fileError: string | null = null) => {
    reading.current = false;
    setState((current) => ({ ...current, reading: null, fileError }));
  }, []);

  const loadDeclaration = useCallback(
    async (param: string) => {
      const id = declarationIdOf(param);
      if (id === null) {
        forgetParam();
        return showBanner({ kind: "error", message: DECLARATION_NOT_FOUND });
      }
      const { source } = getDraft();
      // Already this declaration's draft (a reload): kept as it is.
      if (source.kind === "declaration" && source.id === id) return forgetParam();
      if (!begin("declaration")) return;
      try {
        const answer = await fromDeclaration(id);
        end();
        const source = { kind: "declaration" as const, id, exempt_plates: answer.exempt_plates };
        offer({ ...draftFromApi(answer, source), declarationId: id });
      } catch (caught) {
        end();
        const error = asApiError(caught);
        if (error.status === 404 || error.status === 400) {
          forgetParam();
          return showBanner({ kind: "error", message: DECLARATION_NOT_FOUND });
        }
        if (error.code === "declaration_unusable") {
          forgetParam();
          const parsed = declarationUnusableSchema.safeParse(error.details ?? {});
          const attendedOrder = parsed.success ? parsed.data.attended_order : null;
          return showBanner({ kind: "declaration_refused", message: error.message, attendedOrder, unlinked: false });
        }
        showBanner({ kind: "error", message: error.message, retry: true });
      }
    },
    [begin, end, forgetParam, fromDeclaration, getDraft, offer, showBanner],
  );

  useEffect(() => {
    if (declarationParam === null || started.current === declarationParam) return;
    started.current = declarationParam;
    // Out of the effect: the banner moves the focus, which can't happen mid-render.
    queueMicrotask(() => void loadDeclaration(declarationParam));
  }, [declarationParam, loadDeclaration]);

  const actions = useMemo<PrefillActions>(
    () => ({
      loadFile: (file) => {
        if (!begin("file")) return;
        showBanner(null);
        fromFile(file).then(
          (answer) => {
            end();
            offer({ ...draftFromApi(answer, { kind: "file" }), declarationId: null });
          },
          (caught: unknown) => {
            const error = asApiError(caught);
            end(error.status === 413 ? FILE_TOO_BIG : error.message);
          },
        );
      },
      retryDeclaration: () => {
        if (declarationParam !== null) void loadDeclaration(declarationParam);
      },
      confirmPending: () => {
        if (state.pending) apply(state.pending);
      },
      cancelPending: () => {
        if (state.pending?.declarationId) forgetParam();
        setState((current) => ({ ...current, pending: null }));
      },
    }),
    [apply, begin, declarationParam, end, forgetParam, fromFile, loadDeclaration, offer, showBanner, state.pending],
  );

  return { state, actions };
}
