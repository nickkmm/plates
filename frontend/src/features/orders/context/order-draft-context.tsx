"use client";

import { type Dispatch, type ReactNode, useLayoutEffect, useMemo, useReducer, useRef } from "react";
import { createStrictContext } from "@/features/orders/context/create-strict-context";
import { type DraftAction, draftReducer, initialState } from "@/features/orders/draft-reducer";
import type { DraftCustomer, DraftHeader, DraftLine, DraftSource, OrderDraft } from "@/features/orders/draft-schema";
import { loadDraft } from "@/features/orders/draft-storage";
import { useDraftAutosave } from "@/features/orders/hooks/use-draft-autosave";
import type { DraftErrors } from "@/features/orders/validate-draft";

type DraftActions = {
  dispatch: Dispatch<DraftAction>;
  /** The draft as it is now, for an event handler that must not re-render with it. */
  getDraft: () => OrderDraft;
};

const PROVIDER = "OrderDraftProvider";
const [DraftProvider, useDraft] = createStrictContext<OrderDraft>("useOrderDraft", PROVIDER);
const [HeaderProvider, useHeader] = createStrictContext<DraftHeader>("useDraftHeader", PROVIDER);
const [CustomerProvider, useCustomer] = createStrictContext<DraftCustomer>("useDraftCustomer", PROVIDER);
const [LinesProvider, useLines] = createStrictContext<readonly DraftLine[]>("useDraftLines", PROVIDER);
const [ErrorsProvider, useErrors] = createStrictContext<DraftErrors>("useDraftErrors", PROVIDER);
const [NoticesProvider, useNotices] = createStrictContext<DraftErrors>("useDraftNotices", PROVIDER);
const [SourceProvider, useSource] = createStrictContext<DraftSource>("useDraftSource", PROVIDER);
const [ActionsProvider, useActions] = createStrictContext<DraftActions>("useDraftActions", PROVIDER);

// The order being typed: the only owner of the typed values, restored from and
// kept in localStorage for this user. Each part has its own context, so typing
// in the header doesn't render the plate lines.
export function OrderDraftProvider({ userId, children }: { userId: number; children: ReactNode }) {
  const [{ draft, errors, notices }, dispatch] = useReducer(draftReducer, userId, (id) => initialState(loadDraft(id)));
  const current = useRef(draft);
  useLayoutEffect(() => {
    current.current = draft;
  }, [draft]);
  useDraftAutosave(userId, draft);
  const actions = useMemo(() => ({ dispatch, getDraft: () => current.current }), []);

  return (
    <ActionsProvider value={actions}>
      <ErrorsProvider value={errors}>
        <NoticesProvider value={notices}>
          <DraftProvider value={draft}>
            <SourceProvider value={draft.source}>
              <HeaderProvider value={draft.header}>
                <CustomerProvider value={draft.customer}>
                  <LinesProvider value={draft.lines}>{children}</LinesProvider>
                </CustomerProvider>
              </HeaderProvider>
            </SourceProvider>
          </DraftProvider>
        </NoticesProvider>
      </ErrorsProvider>
    </ActionsProvider>
  );
}

/** The whole order being typed. */
export const useOrderDraft = useDraft;
export const useDraftHeader = useHeader;
export const useDraftCustomer = useCustomer;
export const useDraftLines = useLines;
/** The message of each bad field, by key ("order_number", "lines.3.city"). */
export const useDraftErrors = useErrors;
/** The warning of each field a loaded draft left to settle, by the same keys. */
export const useDraftNotices = useNotices;
/** Where the draft was filled from: nothing, a file or a declaration. */
export const useDraftSource = useSource;
export const useDraftActions = useActions;
