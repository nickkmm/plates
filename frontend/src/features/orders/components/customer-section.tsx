"use client";

import { useRef } from "react";
import { Combobox } from "@/components/combobox";
import { KeyboardHint } from "@/components/keyboard-hint";
import type { CustomerSummary } from "@/features/customers";
import { useCustomerSearch } from "@/features/orders/api/use-customer-search";
import { ExistingCustomerDetails, NewCustomerDetails } from "@/features/orders/components/customer-details";
import { FormSection } from "@/features/orders/components/form-section";
import { useDraftActions, useDraftCustomer } from "@/features/orders/context/order-draft-context";
import { sameCustomerName } from "@/features/orders/customer-rules";
import { CUSTOMER_SEARCH_KEY, fieldId } from "@/features/orders/field-id";
import { useDraftField } from "@/features/orders/hooks/use-draft-field";

type Option = Pick<CustomerSummary, "id" | "name"> & Partial<CustomerSummary>;

// More than these are found faster by typing than by scrolling.
const MAX_OPTIONS = 50;
export const SEARCH_FAILED = "No pudimos buscar clientes. Revisa tu conexión e inténtalo de nuevo.";

function optionLabel({ name, document_type, document_number }: Option): string {
  return document_number ? `${name}, ${[document_type, document_number].filter(Boolean).join(" ")}` : name;
}

// Who the order is for: a stored customer, or a new one typed here.
export function CustomerSection() {
  const customer = useDraftCustomer();
  const { dispatch } = useDraftActions();
  const search = useCustomerSearch();
  const field = useDraftField("requested_by");
  const found = useRef<readonly Option[]>([]);
  const isNew = customer.kind === "new";

  function select({ id, name }: Option) {
    dispatch({ type: "selectCustomer", id, name });
  }

  // Creating a customer that exists would only reuse it: choose it instead.
  function create(name: string) {
    const existing = found.current.find((option) => sameCustomerName(option.name, name));
    if (existing) select(existing);
    else dispatch({ type: "createCustomer", name });
  }

  return (
    <FormSection
      title="Cliente"
      aside={
        <span aria-hidden="true" className="hidden items-center gap-2 text-sm text-muted-foreground xl:flex">
          Buscar <KeyboardHint keys="/" />
        </span>
      }
    >
      <Combobox<Option>
        {...field}
        id={fieldId(CUSTOMER_SEARCH_KEY)}
        // A new customer's name is its own field, with the error under it.
        error={isNew ? undefined : field.error}
        notice={isNew ? undefined : field.notice}
        label="Cliente"
        placeholder="Buscar por nombre o documento"
        searchPlaceholder="Nombre o documento"
        required
        search={async (query) => {
          found.current = await search(query);
          return found.current.slice(0, MAX_OPTIONS);
        }}
        errorText={SEARCH_FAILED}
        getOptionLabel={optionLabel}
        getOptionValue={(option) => String(option.id)}
        value={customer.kind === "none" ? null : { id: 0, name: isNew ? "Cliente nuevo" : customer.name }}
        onChange={select}
        createLabel={(query) => `Crear cliente nuevo "${query}"`}
        onCreate={create}
      />
      {isNew && <NewCustomerDetails />}
      {customer.kind === "existing" && <ExistingCustomerDetails key={customer.id} id={customer.id} />}
    </FormSection>
  );
}
