import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toastSuccess } from "@/components/toast";
import { type Customer, customerKeys, customerQuery, type CustomerRef } from "@/features/customers";
import { orderKeys } from "@/features/orders/api/order-keys";
import { useCreateOrder } from "@/features/orders/api/use-create-order";
import { useDraftActions } from "@/features/orders/context/order-draft-context";
import { memberName } from "@/features/orders/customer-rules";
import { BANNER_KEY, CUSTOMER_LOAD_ERROR_KEY, focusField } from "@/features/orders/field-id";
import { toTariffs } from "@/features/orders/hooks/use-tariffs";
import type { OrderBanner } from "@/features/orders/order-banner";
import { type Confirmations, toOrderBody } from "@/features/orders/order-body";
import { conflictOf, placeFieldErrors, type SaveConflict } from "@/features/orders/save-conflict";
import { declarationUnusableSchema, type Order, orderHref, type SameDocumentCustomer } from "@/features/orders/schemas";
import { validateDraft } from "@/features/orders/validate-draft";
import { type PlateTypePrice, priceKeys } from "@/features/pricing";
import { ApiError, UNEXPECTED_MESSAGE } from "@/lib/api/errors";
import { usePermission } from "@/lib/auth";
import { todayInBogota } from "@/lib/dates";
import { clearStoredOrderDraft } from "@/lib/order-draft-storage";

export type SaveState = {
  saving: boolean;
  /** The message no field owns, at the top of the form. */
  banner: OrderBanner | null;
  conflict: SaveConflict | null;
  /** The order number whose orders are about to be replaced. */
  replacing: string | null;
};

export type SaveActions = {
  save: () => void;
  confirmConflict: (kind: SaveConflict["kind"]) => void;
  selectExistingCustomer: (customer: SameDocumentCustomer) => void;
  selectCompany: (company: CustomerRef) => void;
  askToReplace: () => void;
  confirmReplace: () => void;
  /** Closes the dialogs and forgets what was confirmed. */
  cancel: () => void;
  /** Shows a message at the top of the form and moves the focus to it; null removes it. */
  showBanner: (banner: OrderBanner | null) => void;
};

const CONFIRMATION_OF: Record<SaveConflict["kind"], Confirmations> = {
  customer: { confirm_new_customer: true },
  order_number: { confirm_order_duplicate: true },
  plates: { confirm_duplicate: true },
};

const IDLE: SaveState = { saving: false, banner: null, conflict: null, replacing: null };

// The declarations feature's queries root at ["declarations"]; attending one
// changes what they show.
const DECLARATIONS_ROOT_KEY = ["declarations"] as const;

// The save: validate, send, and answer each refusal where it belongs (a field,
// a dialog or the banner). One request at a time, and every failure keeps what
// was typed. State changes that move the focus are flushed first, because a
// field is disabled while the request runs and a disabled field can't take it.
export function useSaveOrder(): { state: SaveState; actions: SaveActions } {
  const { dispatch, getDraft } = useDraftActions();
  const queryClient = useQueryClient();
  const { mutateAsync } = useCreateOrder();
  const canViewOrders = usePermission("records.view");
  const [state, setState] = useState<SaveState>(IDLE);
  const inFlight = useRef(false);
  const confirmed = useRef<Confirmations>({});
  const returnTo = useRef<HTMLElement | null>(null);

  const actions = useMemo<SaveActions>(() => {
    const isConfirming = () => Object.keys(confirmed.current).length > 0;

    function settle(next: Partial<SaveState>, focusKey?: string) {
      flushSync(() => setState({ ...IDLE, ...next }));
      if (!focusKey || !focusField(focusKey)) returnTo.current?.focus();
    }

    function showErrors(errors: Record<string, string>, message: string | null = null) {
      dispatch({ type: "setErrors", errors });
      settle({ banner: message ? { kind: "error", message } : null }, Object.keys(errors)[0] ?? BANNER_KEY);
    }

    function finish(order: Order) {
      const verb = confirmed.current.replace ? "reemplazado" : "guardado";
      const { source } = getDraft();
      dispatch({ type: "reset" });
      settle({}, "order_number");
      clearStoredOrderDraft();
      const attended = source.kind === "declaration" ? `. La declaración #${source.id} quedó atendida.` : "";
      toastSuccess(
        `Pedido ${order.order_number} ${verb}${attended}`,
        canViewOrders ? { link: { label: "Ver pedido", href: orderHref(order.id) } } : undefined,
      );
      void queryClient.invalidateQueries({ queryKey: orderKeys.all });
      void queryClient.invalidateQueries({ queryKey: customerKeys.all });
      if (attended) void queryClient.invalidateQueries({ queryKey: DECLARATIONS_ROOT_KEY });
    }

    // The declaration can't be attended: the draft keeps everything but the
    // link, so the next save goes without it.
    function refuseDeclaration(error: ApiError) {
      const parsed = declarationUnusableSchema.safeParse(error.details ?? {});
      dispatch({ type: "unlinkDeclaration" });
      const attendedOrder = parsed.success ? parsed.data.attended_order : null;
      settle({ banner: { kind: "declaration_refused", message: error.message, attendedOrder, unlinked: true } }, BANNER_KEY);
    }

    function refuse(error: ApiError) {
      if (error.code === "declaration_unusable") return refuseDeclaration(error);
      const conflict = conflictOf(error);
      if (conflict) {
        // The focus goes back to the form first, so the dialog returns it there.
        if (!isConfirming()) settle({});
        return setState({ ...IDLE, conflict });
      }
      if (error.fields) {
        const placed = placeFieldErrors(error.fields, getDraft());
        return showErrors(placed.errors, placed.banner);
      }
      settle({ banner: { kind: "error", message: error.message } }, BANNER_KEY);
    }

    async function waitForCustomer(id: number): Promise<Customer | undefined> {
      const query = customerQuery(id);
      const cached = queryClient.getQueryData(query.queryKey);
      if (cached) return cached;
      setState((current) => ({ ...current, saving: true, banner: null }));
      // Its block shows the error with "Reintentar".
      return queryClient.ensureQueryData(query).catch(() => undefined);
    }

    async function send() {
      const { customer } = getDraft();
      const stored = customer.kind === "existing" ? await waitForCustomer(customer.id) : null;
      if (stored === undefined) return settle({}, CUSTOMER_LOAD_ERROR_KEY);

      const draft = getDraft();
      const today = todayInBogota();
      const errors = validateDraft(draft, { today, stored });
      if (Object.keys(errors).length > 0) return showErrors(errors);

      setState((current) => ({ ...current, saving: true, banner: null }));
      const tariffs = toTariffs(queryClient.getQueryData<PlateTypePrice[]>(priceKeys.list()));
      const answer = await mutateAsync(toOrderBody(draft, { today, stored, tariffs }, confirmed.current)).catch(
        (error: unknown) =>
          error instanceof ApiError ? error : new ApiError(0, "unexpected_response", UNEXPECTED_MESSAGE),
      );
      if (answer instanceof ApiError) refuse(answer);
      else finish(answer);
    }

    function start(confirmations: Confirmations) {
      if (inFlight.current) return;
      inFlight.current = true;
      confirmed.current = confirmations;
      void send().finally(() => {
        inFlight.current = false;
      });
    }

    return {
      save: () => {
        if (!inFlight.current) returnTo.current = document.activeElement as HTMLElement | null;
        start({});
      },
      confirmConflict: (kind) => start({ ...confirmed.current, ...CONFIRMATION_OF[kind] }),
      selectExistingCustomer: ({ id, name }) => {
        if (inFlight.current) return;
        flushSync(() => dispatch({ type: "selectCustomer", id, name }));
        start(confirmed.current);
      },
      selectCompany: ({ id, name }) => {
        if (inFlight.current) return;
        flushSync(() => {
          dispatch({ type: "renameCustomer", name: memberName(getDraft().customer.name, name) });
          dispatch({ type: "setCustomerParent", parent: { id, name, has_document: false } });
        });
        start(confirmed.current);
      },
      askToReplace: () => setState({ ...IDLE, replacing: getDraft().header.order_number.trim() }),
      confirmReplace: () => {
        const { confirm_new_customer } = confirmed.current;
        start({ ...(confirm_new_customer && { confirm_new_customer }), replace: true });
      },
      cancel: () => {
        if (!inFlight.current) settle({});
      },
      showBanner: (banner) => {
        if (inFlight.current) return;
        returnTo.current = null;
        settle({ banner }, banner ? BANNER_KEY : undefined);
      },
    };
  }, [canViewOrders, dispatch, getDraft, mutateAsync, queryClient]);

  return { state, actions };
}
