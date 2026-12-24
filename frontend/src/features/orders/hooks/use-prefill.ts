import { parseAsString, useQueryStates } from "nuqs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDraftFromFile, useDraftFromLink } from "@/features/orders/api/use-order-drafts";
import { useDraftActions } from "@/features/orders/context/order-draft-context";
import { useSaveActions } from "@/features/orders/context/order-save-context";
import { type LoadedDraft, draftFromApi } from "@/features/orders/draft-from-api";
import { type DraftLink, isLinked, LINK_RULES, linkedSource, refusedLinkKind } from "@/features/orders/draft-links";
import { isBlankDraft } from "@/features/orders/draft-schema";
import type { LoadedSource } from "@/features/orders/order-banner";
import { linkUnusableSchema } from "@/features/orders/schemas";
import { ApiError, UNEXPECTED_MESSAGE } from "@/lib/api/errors";

/** Flask's request limit: a bigger file never reaches the API. */
export const MAX_FILE_BYTES = 12 * 1024 * 1024;
export const FILE_TOO_BIG = "El archivo pesa más de 12 MB. Sube uno más liviano.";
/** A pedido file: PDF or Excel. */
export const PEDIDO_ACCEPT = ["application/pdf", ".pdf", ".xlsx"];

export type PendingDraft = LoadedDraft<LoadedSource>;

export type PrefillState = {
  reading: "file" | "link" | null;
  fileError: string | null;
  pending: PendingDraft | null;
};

export type PrefillActions = {
  loadFile: (file: File) => void;
  retryLink: () => void;
  confirmPending: () => void;
  cancelPending: () => void;
};

export const asApiError = (error: unknown) =>
  error instanceof ApiError ? error : new ApiError(0, "unexpected_response", UNEXPECTED_MESSAGE);

const LINK_PARAMS = { declaration_id: parseAsString, customer_pedido_id: parseAsString };

type RequestedLink = { kind: DraftLink["kind"]; param: string };

function requestedLink(declaration: string | null, pedido: string | null): RequestedLink | null {
  if (declaration !== null) return { kind: "declaration", param: declaration };
  return pedido === null ? null : { kind: "customer_pedido", param: pedido };
}

function linkOf({ kind, param }: RequestedLink): DraftLink | null {
  return /^\d+$/.test(param) && Number(param) > 0 ? { kind, id: Number(param) } : null;
}

export function usePrefill(): { state: PrefillState; actions: PrefillActions } {
  const { dispatch, getDraft } = useDraftActions();
  const { showBanner } = useSaveActions();
  const fromFile = useDraftFromFile().mutateAsync;
  const fromLink = useDraftFromLink().mutateAsync;
  const [params, setParams] = useQueryStates(LINK_PARAMS, { history: "replace" });
  const { declaration_id: declarationParam, customer_pedido_id: pedidoParam } = params;
  const requested = useMemo(() => requestedLink(declarationParam, pedidoParam), [declarationParam, pedidoParam]);
  const [state, setState] = useState<PrefillState>({ reading: null, fileError: null, pending: null });
  const reading = useRef(false);
  const started = useRef<string | null>(null);

  const forgetLink = useCallback(() => void setParams(null), [setParams]);

  const apply = useCallback(
    ({ draft, notices, unplaced }: PendingDraft) => {
      dispatch({ type: "load", draft, notices });
      setState((current) => ({ ...current, pending: null }));
      if (isLinked(draft.source)) forgetLink();
      showBanner({ kind: "loaded", source: draft.source, notices: unplaced });
    },
    [dispatch, forgetLink, showBanner],
  );

  const offer = useCallback(
    (loaded: PendingDraft) => {
      if (isBlankDraft(getDraft())) apply(loaded);
      else setState((current) => ({ ...current, pending: loaded }));
    },
    [apply, getDraft],
  );

  const begin = useCallback((what: "file" | "link") => {
    if (reading.current) return false;
    reading.current = true;
    setState({ reading: what, fileError: null, pending: null });
    return true;
  }, []);

  const end = useCallback((fileError: string | null = null) => {
    reading.current = false;
    setState((current) => ({ ...current, reading: null, fileError }));
  }, []);

  const loadLink = useCallback(
    async (request: RequestedLink) => {
      const { notFound } = LINK_RULES[request.kind];
      const link = linkOf(request);
      if (link === null) {
        forgetLink();
        return showBanner({ kind: "error", message: notFound });
      }
      const { source } = getDraft();
      if (isLinked(source) && source.kind === link.kind && source.id === link.id) return forgetLink();
      if (!begin("link")) return;
      try {
        const answer = await fromLink(link);
        end();
        offer(draftFromApi(answer, linkedSource(link, answer)));
      } catch (caught) {
        end();
        const error = asApiError(caught);
        if (error.status === 404 || error.status === 400) {
          forgetLink();
          return showBanner({ kind: "error", message: notFound });
        }
        const refused = refusedLinkKind(error);
        if (refused) {
          forgetLink();
          const parsed = linkUnusableSchema.safeParse(error.details ?? {});
          const attendedOrder = parsed.success ? parsed.data.attended_order : null;
          return showBanner({ kind: "source_refused", source: refused, message: error.message, attendedOrder, unlinked: false });
        }
        showBanner({ kind: "error", message: error.message, retry: true });
      }
    },
    [begin, end, forgetLink, fromLink, getDraft, offer, showBanner],
  );

  useEffect(() => {
    if (requested === null) return;
    const key = `${requested.kind}:${requested.param}`;
    if (started.current === key) return;
    started.current = key;
    queueMicrotask(() => void loadLink(requested));
  }, [requested, loadLink]);

  const actions = useMemo<PrefillActions>(
    () => ({
      loadFile: (file) => {
        if (!begin("file")) return;
        showBanner(null);
        fromFile(file).then(
          (answer) => {
            end();
            offer(draftFromApi(answer, { kind: "file" }));
          },
          (caught: unknown) => {
            const error = asApiError(caught);
            end(error.status === 413 ? FILE_TOO_BIG : error.message);
          },
        );
      },
      retryLink: () => {
        if (requested !== null) void loadLink(requested);
      },
      confirmPending: () => {
        if (state.pending) apply(state.pending);
      },
      cancelPending: () => {
        if (state.pending && isLinked(state.pending.draft.source)) forgetLink();
        setState((current) => ({ ...current, pending: null }));
      },
    }),
    [apply, begin, end, forgetLink, fromFile, loadLink, offer, requested, showBanner, state.pending],
  );

  return { state, actions };
}
