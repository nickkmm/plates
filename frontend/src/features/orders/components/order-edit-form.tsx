"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo } from "react";
import { type FieldErrors, FormProvider, useForm, useWatch } from "react-hook-form";
import { FormBanner } from "@/components/form-banner";
import { useCities } from "@/features/orders/api/use-cities";
import { OrderEditDispatchSection } from "@/features/orders/components/order-edit-dispatch-section";
import { OrderEditOrderSection } from "@/features/orders/components/order-edit-order-section";
import { OrderEditPaymentSection } from "@/features/orders/components/order-edit-payment-section";
import { OrderEditPlates } from "@/features/orders/components/order-edit-plates";
import { OrderEditProvider } from "@/features/orders/context/order-edit-context";
import { useRequesterSuggestions } from "@/features/orders/hooks/use-requester-suggestions";
import { useTariffs } from "@/features/orders/hooks/use-tariffs";
import { useToday } from "@/features/orders/hooks/use-today";
import {
  editFieldId,
  firstInvalidField,
  type OrderEditValues,
  type OrderUpdate,
  orderEditSchema,
  placeEditErrors,
  toEditValues,
  toOrderUpdate,
} from "@/features/orders/order-edit-schema";
import type { Order } from "@/features/orders/schemas";
import type { ApiError } from "@/lib/api/errors";

type OrderEditFormProps = {
  /** The order as it was when the edit started; a refetch meanwhile changes nothing typed. */
  order: Order;
  /** The id the footer's submit button points at (form="..."). */
  formId: string;
  onSubmit: (body: OrderUpdate) => void;
  /** The last failed save: field errors go under their fields, the rest in one banner. */
  error: ApiError | null;
  saving: boolean;
  onDirtyChange: (dirty: boolean) => void;
};

// The order panel's edit mode: the whole order as a form, prefilled from the
// saved order and sent whole on save.
export function OrderEditForm({ order, formId, onSubmit, error, saving, onDirtyChange }: OrderEditFormProps) {
  const today = useToday();
  const tariffs = useTariffs();
  const cities = useCities();
  const schema = useMemo(() => orderEditSchema(today), [today]);
  const form = useForm<OrderEditValues>({
    resolver: zodResolver(schema),
    // Validate a field when it first loses focus, then on every change.
    mode: "onTouched",
    defaultValues: toEditValues(order),
    // The selects take no ref: the first invalid field is focused by its id.
    shouldFocusError: false,
  });
  const { control, getValues, handleSubmit, setError, formState } = form;
  const requestedBy = useWatch({ control, name: "requested_by" });
  // The stored name needs no suggestions until it is changed.
  const requesters = useRequesterSuggestions(requestedBy === order.requested_by ? "" : requestedBy);

  useEffect(() => onDirtyChange(formState.isDirty), [formState.isDirty, onDirtyChange]);

  const placement = useMemo(
    () => (error?.code === "invalid_fields" && error.fields ? placeEditErrors(error.fields, getValues("lines").length) : null),
    [error, getValues],
  );

  useEffect(() => {
    if (!placement) return;
    for (const [path, message] of placement.placed) setError(path, { type: "server", message });
    const first = placement.placed[0];
    if (first) document.getElementById(editFieldId(formId, first[0]))?.focus();
  }, [placement, setError, formId]);

  function focusFirstError(errors: FieldErrors<OrderEditValues>) {
    const path = firstInvalidField(errors, getValues("lines").length);
    if (path) document.getElementById(editFieldId(formId, path))?.focus();
  }

  const banner = error ? (placement ? placement.banner : error.message) : null;

  return (
    <FormProvider {...form}>
      <OrderEditProvider formId={formId} saving={saving}>
        <form
          id={formId}
          noValidate
          aria-label={`Editar el pedido ${order.order_number}`}
          onSubmit={handleSubmit((values) => onSubmit(toOrderUpdate(values)), focusFirstError)}
          className="flex flex-col gap-8"
        >
          {banner && <FormBanner message={banner} />}
          <OrderEditOrderSection today={today} requesters={requesters} />
          <OrderEditPaymentSection />
          <OrderEditDispatchSection />
          <OrderEditPlates cities={cities} tariffs={tariffs} />
        </form>
      </OrderEditProvider>
    </FormProvider>
  );
}
