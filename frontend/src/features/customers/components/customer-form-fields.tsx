import { type ReactNode, useId, useState } from "react";
import { Controller, type Control, type FieldErrors, type UseFormRegister } from "react-hook-form";
import { describedByOf, FormField } from "@/components/form-field";
import { SuggestInput } from "@/components/suggest-input";
import { ParentCustomerField } from "@/features/customers/components/parent-customer-field";
import { SelectField } from "@/features/customers/components/select-field";
import { TextField } from "@/features/customers/components/text-field";
import {
  CUSTOMER_TYPES,
  DOCUMENT_RELATIONS,
  DOCUMENT_TYPES,
  type Customer,
  type CustomerFormInput,
  type CustomerFormValues,
  type CustomerRef,
  allowsAddress,
  allowsDocumentRelation,
  parentHint,
} from "@/features/customers/schemas";

type CustomerFormFieldsProps = {
  customer: Customer;
  register: UseFormRegister<CustomerFormInput>;
  control: Control<CustomerFormInput, unknown, CustomerFormValues>;
  errors: FieldErrors<CustomerFormInput>;
  /** The type being typed, which decides the enabled fields. */
  type: string;
  onTypeChange: (type: string) => void;
  municipalities: readonly string[];
};

// The fields of CustomerForm, with the labels of today's screen, in three
// groups: who the customer is, how to reach them and where they are.
export function CustomerFormFields({
  customer, register, control, errors, type, onTypeChange, municipalities,
}: CustomerFormFieldsProps) {
  const municipalityId = useId();
  const address = allowsAddress(type);
  const [chosenParent, setChosenParent] = useState<CustomerRef | null>(null);
  const parentOf = (id: string) => [chosenParent, customer.parent].find((parent) => String(parent?.id) === id) ?? null;

  return (
    <>
      <FieldGroup legend="Identificación">
        <TextField label="Nombre" autoComplete="off" error={errors.name?.message} {...register("name")} />
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <SelectField
              label="Tipo de cliente"
              options={CUSTOMER_TYPES}
              value={field.value}
              onChange={(next) => {
                field.onChange(next);
                onTypeChange(next);
              }}
              onBlur={field.onBlur}
              ref={field.ref}
              error={errors.type?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="parent_customer_id"
          render={({ field }) => (
            <ParentCustomerField
              customerId={customer.id}
              value={parentOf(field.value)}
              onChange={(parent) => {
                setChosenParent(parent);
                field.onChange(parent ? String(parent.id) : "");
              }}
              onBlur={field.onBlur}
              disabled={customer.members.length > 0}
              hint={parentHint(customer)}
              error={errors.parent_customer_id?.message}
            />
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={control}
            name="document_type"
            render={({ field }) => (
              <SelectField
                label="Tipo de documento"
                options={DOCUMENT_TYPES}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                ref={field.ref}
                error={errors.document_type?.message}
              />
            )}
          />
          <TextField
            label="N.º de documento"
            autoComplete="off"
            error={errors.document_number?.message}
            {...register("document_number")}
          />
        </div>
        <Controller
          control={control}
          name="document_relation"
          render={({ field }) => (
            <SelectField
              label="Propietario/Poseedor"
              options={DOCUMENT_RELATIONS}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
              disabled={!allowsDocumentRelation(type)}
              error={errors.document_relation?.message}
            />
          )}
        />
      </FieldGroup>
      <FieldGroup legend="Contacto">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Teléfono" type="tel" autoComplete="off" error={errors.phone?.message} {...register("phone")} />
          <TextField label="Correo" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
        </div>
      </FieldGroup>
      <FieldGroup legend="Ubicación">
        <TextField
          label="Dirección"
          autoComplete="off"
          disabled={!address}
          error={errors.address?.message}
          {...register("address")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Barrio"
            autoComplete="off"
            disabled={!address}
            error={errors.neighborhood?.message}
            {...register("neighborhood")}
          />
          <Controller
            control={control}
            name="municipality"
            render={({ field }) => (
              <FormField id={municipalityId} label="Municipio" error={errors.municipality?.message}>
                <SuggestInput
                  id={municipalityId}
                  listLabel="Municipios"
                  suggestions={municipalities}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                  disabled={!address}
                  aria-invalid={errors.municipality ? true : undefined}
                  aria-describedby={describedByOf(municipalityId, errors.municipality?.message)}
                />
              </FormField>
            )}
          />
        </div>
      </FieldGroup>
    </>
  );
}

function FieldGroup({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 border-t pt-4 first:border-t-0 first:pt-0">
      <legend className="float-left w-full text-base font-semibold text-foreground">{legend}</legend>
      {children}
    </fieldset>
  );
}
