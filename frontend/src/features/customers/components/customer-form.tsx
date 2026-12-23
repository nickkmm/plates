"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type Ref, useEffect, useImperativeHandle } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CustomerFormFields } from "@/features/customers/components/customer-form-fields";
import {
  ADDRESS_FIELDS,
  CUSTOMER_FIELDS,
  type Customer,
  type CustomerField,
  type CustomerFormInput,
  type CustomerFormValues,
  type CustomerChanges,
  allowsAddress,
  allowsDocumentRelation,
  changedFields,
  customerFormSchema,
  toFormValues,
} from "@/features/customers/schemas";
import type { ApiError } from "@/lib/api/errors";

/** What the panel may ask of the form: focus a field (and so scroll it into view). */
export type CustomerFormHandle = { focusField: (field: "type" | "document_type") => void };

type CustomerFormProps = {
  ref?: Ref<CustomerFormHandle>;
  customer: Customer;
  /** The id the footer's submit button points at (form="..."). */
  formId: string;
  onSubmit: (changes: CustomerChanges) => void;
  /** The last failed save: field errors go under their fields, the rest in one banner. */
  error?: ApiError | null;
  pending?: boolean;
  municipalities?: readonly string[];
};

function isCustomerField(key: string): key is CustomerField {
  return (CUSTOMER_FIELDS as string[]).includes(key);
}

// The edit form of the side panel, prefilled from the stored customer. It
// sends only the changed fields, and follows the type rules of
// app/customers/service.py: a type that excludes a field disables and clears it.
export function CustomerForm({
  ref, customer, formId, onSubmit, error = null, pending = false, municipalities = [],
}: CustomerFormProps) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    setFocus,
    formState: { errors, dirtyFields },
  } = useForm<CustomerFormInput, unknown, CustomerFormValues>({
    resolver: zodResolver(customerFormSchema),
    // Validate a field when it first loses focus, then on every change.
    mode: "onTouched",
    defaultValues: toFormValues(customer),
  });
  const type = useWatch({ control, name: "type" });
  useImperativeHandle(ref, () => ({ focusField: (field) => setFocus(field) }), [setFocus]);

  // A saved customer comes back as a new object: the form starts from it.
  useEffect(() => {
    reset(toFormValues(customer));
  }, [customer, reset]);

  useEffect(() => {
    if (error?.code === "invalid_fields" && error.fields) {
      for (const [field, message] of Object.entries(error.fields)) {
        if (isCustomerField(field)) setError(field, { type: "server", message });
      }
    } else if (error?.code === "customer_name_exists") {
      setError("name", { type: "server", message: error.message }, { shouldFocus: true });
    }
  }, [error, setError]);

  const banner =
    error && error.code !== "customer_name_exists" && !(error.code === "invalid_fields" && error.fields)
      ? error.message
      : null;

  function changeType(next: string) {
    const options = { shouldDirty: true };
    if (!allowsDocumentRelation(next)) setValue("document_relation", "", options);
    if (!allowsAddress(next)) for (const field of ADDRESS_FIELDS) setValue(field, "", options);
  }

  return (
    <form
      id={formId}
      noValidate
      onSubmit={handleSubmit((values) => onSubmit(changedFields(values, dirtyFields)))}
      className="flex flex-col gap-4"
    >
      {banner && (
        <div
          role="alert"
          className="rounded-lg border border-danger bg-danger-tint px-3 py-2.5 text-sm leading-normal text-danger"
        >
          {banner}
        </div>
      )}
      <fieldset disabled={pending} className="contents">
        <CustomerFormFields
          customer={customer}
          register={register}
          control={control}
          errors={errors}
          type={type}
          onTypeChange={changeType}
          municipalities={municipalities}
        />
      </fieldset>
    </form>
  );
}
