import type { ReactNode } from "react";
import { describedByOf, FormField } from "@/components/form-field";
import { SuggestInput } from "@/components/suggest-input";
import { CUSTOMER_TYPES, DOCUMENT_RELATIONS, DOCUMENT_TYPES } from "@/features/customers";
import { ChoiceField } from "@/features/orders/components/choice-field";
import { TextField } from "@/features/orders/components/text-field";
import { type CustomerValues, fieldApplies } from "@/features/orders/customer-rules";
import type { CustomerField } from "@/features/orders/draft-schema";

type CustomerFieldsProps = CustomerValues & {
  /** Each field's DOM id. */
  idOf: (field: CustomerField) => string;
  errorOf: (field: CustomerField) => string | undefined;
  onChange: (field: CustomerField, value: string) => void;
  onBlur: (field: CustomerField) => void;
  disabled?: boolean;
  /** The customer's name, first in the grid, while it is being created. */
  nameField?: ReactNode;
  municipalities?: readonly string[];
  documentRequired?: boolean;
};

const CHOICES: Partial<Record<CustomerField, readonly string[]>> = {
  type: CUSTOMER_TYPES,
  document_type: DOCUMENT_TYPES,
  document_relation: DOCUMENT_RELATIONS,
};
const INPUT_TYPES: Partial<Record<CustomerField, string>> = { phone: "tel", email: "email" };

const FIELDS: readonly { field: CustomerField; label: string; required?: boolean }[] = [
  { field: "type", label: "Tipo de cliente" },
  { field: "document_type", label: "Tipo de documento", required: true },
  { field: "document_number", label: "N.º de documento", required: true },
  { field: "document_relation", label: "Propietario/Poseedor" },
  { field: "phone", label: "Teléfono" },
  { field: "email", label: "Correo" },
  { field: "address", label: "Dirección" },
  { field: "neighborhood", label: "Barrio" },
  { field: "municipality", label: "Municipio" },
];

// The customer's data. A stored value is locked (an order never overwrites
// it) and a field the customer type doesn't have is disabled.
export function CustomerFields({
  values, locked, idOf, errorOf, onChange, onBlur, disabled = false, nameField, municipalities = [], documentRequired = true,
}: CustomerFieldsProps) {
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2 md:grid-cols-3">
      {nameField}
      {FIELDS.map(({ field, label, required: requiredField }) => {
        const required = requiredField && documentRequired;
        const isLocked = locked.has(field);
        const shared = {
          id: idOf(field),
          label,
          required,
          value: values[field],
          error: errorOf(field),
          disabled: disabled || !fieldApplies(field, values.type),
          onChange: (value: string) => onChange(field, value),
          onBlur: () => onBlur(field),
        };
        const options = CHOICES[field];
        if (options && !isLocked) {
          const noneLabel = required ? undefined : "Sin definir";
          return <ChoiceField key={field} {...shared} options={options} noneLabel={noneLabel} />;
        }
        if (field === "municipality" && !isLocked) {
          return (
            <FormField key={field} id={shared.id} label={label} error={shared.error}>
              <SuggestInput
                id={shared.id}
                listLabel="Municipios"
                suggestions={municipalities}
                value={shared.value}
                onChange={shared.onChange}
                onBlur={shared.onBlur}
                disabled={shared.disabled}
                aria-invalid={shared.error ? true : undefined}
                aria-describedby={describedByOf(shared.id, shared.error)}
              />
            </FormField>
          );
        }
        return <TextField key={field} {...shared} type={INPUT_TYPES[field]} readOnly={isLocked} />;
      })}
    </div>
  );
}
