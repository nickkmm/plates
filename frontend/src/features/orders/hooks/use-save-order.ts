import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toastSuccess } from "@/components/toast";
import { type Customer, customerKeys, customerQuery } from "@/features/customers";
import { orderKeys } from "@/features/orders/api/order-keys";
import { useCreateOrder } from "@/features/orders/api/use-create-order";
import { useDraftActions } from "@/features/orders/context/order-draft-context";
import { BANNER_KEY, CUSTOMER_LOAD_ERROR_KEY, focusField } from "@/features/orders/field-id";
import { toTariffs } from "@/features/orders/hooks/use-tariffs";
import { type Confirmations, toOrderBody } from "@/features/orders/order-body";
import { conflictOf, placeFieldErrors, type SaveConflict } from "@/features/orders/save-conflict";
import { type Order, orderHref } from "@/features/orders/schemas";
import { validateDraft } from "@/features/orders/validate-draft";
import { type PlateTypePrice, priceKeys } from "@/features/pricing";
import { ApiError, UNEXPECTED_MESSAGE } from "@/lib/api/errors";
import { usePermission } from "@/lib/auth";
import { todayInBogota } from "@/lib/dates";
import { clearStoredOrderDraft } from "@/lib/order-draft-storage";

export type SaveState = {
  saving: boolean;
  /** The message no field owns, at the top of the form. */
  banner: string | null;
  conflict: SaveConflict | null;
  /** The order number whose orders are about to be replaced. */
  replacing: string | null;
};

export type SaveActions = {
  save: () => void;
  confirmConflict: (kind: SaveConflict["kind"]) => void;
  askToReplace: () => void;
  confirmReplace: () => void;
  /** Closes the dialogs and forgets what was confirmed. */
  cancel: () => void;
};

const IDLE: SaveState = { saving: false, banner: null, conflict: null, replacing: null };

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

    function showErrors(errors: Record<string, string>, banner: string | null = null) {
      dispatch({ type: "setErrors", errors });
      settle({ banner }, Object.keys(errors)[0] ?? BANNER_KEY);
    }

    function finish(order: Order) {
      const verb = confirmed.current.replace ? "reemplazado" : "guardado";
      dispatch({ type: "reset" });
      settle({}, "order_number");
      clearStoredOrderDraft();
      toastSuccess(
        `Pedido ${order.order_number} ${verb}`,
        canViewOrders ? { link: { label: "Ver pedido", href: orderHref(order.id) } } : undefined,
      );
      void queryClient.invalidateQueries({ queryKey: orderKeys.all });
      void queryClient.invalidateQueries({ queryKey: customerKeys.all });
    }

    function refuse(error: ApiError) {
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
      settle({ banner: error.message }, BANNER_KEY);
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
      confirmConflict: (kind) =>
        start({
          ...confirmed.current,
          ...(kind === "order_number" ? { confirm_order_duplicate: true } : { confirm_duplicate: true }),
        }),
      askToReplace: () => setState({ ...IDLE, replacing: getDraft().header.order_number.trim() }),
      confirmReplace: () => start({ replace: true }),
      cancel: () => {
        if (!inFlight.current) settle({});
      },
    };
  }, [canViewOrders, dispatch, getDraft, mutateAsync, queryClient]);

  return { state, actions };
}
