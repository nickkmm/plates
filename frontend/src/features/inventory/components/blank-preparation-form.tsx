"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { BlankPreparationFields } from "@/features/inventory/components/blank-preparation-fields";
import {
  BLANK_PREPARATION_FIELDS,
  type BlankPreparationCreate,
  type BlankPreparationField,
  type BlankPreparationFormInput,
  type BlankPreparationFormValues,
  blankPreparationFormSchema,
  emptyFormValues,
  toCreateBody,
} from "@/features/inventory/schemas";
import type { ApiError } from "@/lib/api/errors";
import { todayInBogota } from "@/lib/dates";

type BlankPreparationFormProps = {
  /** The id the footer's submit button points at (form="..."). */
  formId: string;
  categories: readonly string[];
  onSubmit: (body: BlankPreparationCreate) => void;
  /** The last failed save: field errors go under their fields, the rest in one banner. */
  error?: ApiError | null;
  pending?: boolean;
};

function isFormField(key: string): key is BlankPreparationField {
  return (BLANK_PREPARATION_FIELDS as string[]).includes(key);
}

// The Alistamiento form of the side panel, validated on blur and on submit
// with the API's rules. Mount a new one (a new key) to start empty again.
export function BlankPreparationForm({ formId, categories, onSubmit, error = null, pending = false }: BlankPreparationFormProps) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<BlankPreparationFormInput, unknown, BlankPreparationFormValues>({
    resolver: zodResolver(blankPreparationFormSchema),
    // Validate a field when it first loses focus, then on every change.
    mode: "onTouched",
    defaultValues: emptyFormValues(todayInBogota()),
  });

  useEffect(() => {
    if (error?.code !== "invalid_fields" || !error.fields) return;
    for (const [field, message] of Object.entries(error.fields)) {
      if (isFormField(field)) setError(field, { type: "server", message });
    }
  }, [error, setError]);

  const banner = error && !(error.code === "invalid_fields" && error.fields) ? error.message : null;

  return (
    <form
      id={formId}
      noValidate
      onSubmit={handleSubmit((values) => onSubmit(toCreateBody(values)))}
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
        <BlankPreparationFields categories={categories} register={register} control={control} errors={errors} />
      </fieldset>
    </form>
  );
}
