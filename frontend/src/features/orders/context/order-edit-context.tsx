"use client";

import { type ReactNode, useMemo } from "react";
import { createStrictContext } from "@/features/orders/context/create-strict-context";
import { type EditFieldPath, editFieldId } from "@/features/orders/order-edit-schema";

type OrderEditValue = {
  /** The id of a field's control, so its label, its error and the focus find it. */
  idOf: (path: EditFieldPath) => string;
  /** While the save runs every field is locked. */
  saving: boolean;
};

const [Provider, useOrderEdit] = createStrictContext<OrderEditValue>("useOrderEdit", "OrderEditProvider");

/** The order edit form's field ids and save state, read by every field of the form. */
export function OrderEditProvider({ formId, saving, children }: { formId: string; saving: boolean; children: ReactNode }) {
  const value = useMemo<OrderEditValue>(() => ({ idOf: (path) => editFieldId(formId, path), saving }), [formId, saving]);
  return <Provider value={value}>{children}</Provider>;
}

export { useOrderEdit };
