import { Controller, type Control, type FieldErrors, type UseFormRegister } from "react-hook-form";
import { SelectField } from "@/features/customers/components/select-field";
import { TextField } from "@/features/customers/components/text-field";
import {
  CUSTOMER_TYPES,
  DOCUMENT_RELATIONS,
  DOCUMENT_TYPES,
  type CustomerFormInput,
  type CustomerFormValues,
  allowsAddress,
  allowsDocumentRelation,
} from "@/features/customers/schemas";

type CustomerFormFieldsProps = {
  register: UseFormRegister<CustomerFormInput>;
  control: Control<CustomerFormInput, unknown, CustomerFormValues>;
  errors: FieldErrors<CustomerFormInput>;
  /** The type being typed, which decides the enabled fields. */
  type: string;
  onTypeChange: (type: string) => void;
};

// The fields of CustomerForm, with the labels of today's screen.
export function CustomerFormFields({ register, control, errors, type, onTypeChange }: CustomerFormFieldsProps) {
  const address = allowsAddress(type);

  return (
    <>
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
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Teléfono" type="tel" autoComplete="off" error={errors.phone?.message} {...register("phone")} />
        <TextField label="Correo" type="email" autoComplete="off" error={errors.email?.message} {...register("email")} />
      </div>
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
        <TextField
          label="Municipio"
          autoComplete="off"
          disabled={!address}
          error={errors.municipality?.message}
          {...register("municipality")}
        />
      </div>
    </>
  );
}
