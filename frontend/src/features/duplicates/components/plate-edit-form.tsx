"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { FormBanner } from "@/components/form-banner";
import { describedByOf, FormField } from "@/components/form-field";
import { PlateInput } from "@/components/plate-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PlateTypeField } from "@/features/duplicates/components/plate-type-field";
import {
  type DuplicatePlate,
  PLATE_EDIT_FIELDS,
  type PlateEdit,
  plateEditSchema,
  type PlateEditValues,
  toEditBody,
  toEditValues,
  typeOptions,
} from "@/features/duplicates/schemas";
import type { ApiError } from "@/lib/api/errors";

type PlateEditFormProps = {
  /** The plate as it was when the edit started. */
  plate: DuplicatePlate;
  onSubmit: (body: PlateEdit) => void;
  onCancel: () => void;
  /** The last failed save: field errors go under their fields, the rest in one banner. */
  error: ApiError | null;
  saving: boolean;
};

// The flagged plate as an inline form, with the fields it can change.
export function PlateEditForm({ plate, onSubmit, onCancel, error, saving }: PlateEditFormProps) {
  const id = useId();
  const { register, control, handleSubmit, setError, setFocus, formState: { errors } } = useForm<PlateEditValues>({
    resolver: zodResolver(plateEditSchema),
    // Validate a field when it first loses focus, then on every change.
    mode: "onTouched",
    defaultValues: toEditValues(plate),
  });
  const type = useWatch({ control, name: "plate_type" });
  const fieldErrors = PLATE_EDIT_FIELDS.filter((field) => error?.fields?.[field]);

  useEffect(() => setFocus("plate_type"), [setFocus]);

  useEffect(() => {
    PLATE_EDIT_FIELDS.filter((field) => error?.fields?.[field]).forEach((field, index) => {
      setError(field, { type: "server", message: error?.fields?.[field] }, { shouldFocus: index === 0 });
    });
  }, [error, setError]);

  return (
    <form
      noValidate
      aria-label="Editar la placa marcada"
      onSubmit={handleSubmit((values) => onSubmit(toEditBody(values, plate)))}
      className="flex flex-col gap-4 rounded-lg border bg-card p-4"
    >
      <h2 className="text-sm text-muted-foreground">Placa marcada</h2>
      {error && fieldErrors.length === 0 && <FormBanner message={error.message} />}
      <Controller
        control={control}
        name="plate_type"
        render={({ field }) => (
          <PlateTypeField
            id={`${id}-type`}
            options={typeOptions(plate.plate_type)}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            triggerRef={field.ref}
            error={errors.plate_type?.message}
            disabled={saving}
          />
        )}
      />
      <FormField id={`${id}-number`} label="Placa" error={errors.plate_number?.message}>
        <Controller
          control={control}
          name="plate_number"
          render={({ field }) => (
            <PlateInput
              {...field}
              id={`${id}-number`}
              plateType={type}
              disabled={saving}
              aria-invalid={errors.plate_number ? true : undefined}
              aria-describedby={describedByOf(`${id}-number`, errors.plate_number?.message)}
            />
          )}
        />
      </FormField>
      <FormField id={`${id}-quantity`} label="Cantidad" error={errors.quantity?.message}>
        <Input
          {...register("quantity")}
          id={`${id}-quantity`}
          inputMode="numeric"
          autoComplete="off"
          readOnly={saving}
          aria-invalid={errors.quantity ? true : undefined}
          aria-describedby={describedByOf(`${id}-quantity`, errors.quantity?.message)}
          className="h-11 w-40"
        />
      </FormField>
      <Controller
        control={control}
        name="is_voided"
        render={({ field }) => (
          <Label className="min-h-11 gap-2">
            <Checkbox ref={field.ref} checked={field.value} onBlur={field.onBlur} onCheckedChange={(checked) => field.onChange(checked === true)} disabled={saving} />
            Anulada
          </Label>
        )}
      />
      <div className="flex flex-wrap justify-end gap-2">
        {/* Pressing it never blurs a field: a field error shown on blur would move it from under the pointer. */}
        <Button variant="ghost" onMouseDown={(event) => event.preventDefault()} onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          Guardar cambios
        </Button>
      </div>
    </form>
  );
}
