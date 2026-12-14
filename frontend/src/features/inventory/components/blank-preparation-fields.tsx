import { useId } from "react";
import { type Control, Controller, type FieldErrors, type UseFormRegister } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errorIdOf, FormField } from "@/features/inventory/components/form-field";
import type { BlankPreparationFormInput, BlankPreparationFormValues } from "@/features/inventory/schemas";

type BlankPreparationFieldsProps = {
  categories: readonly string[];
  register: UseFormRegister<BlankPreparationFormInput>;
  control: Control<BlankPreparationFormInput, unknown, BlankPreparationFormValues>;
  errors: FieldErrors<BlankPreparationFormInput>;
};

function invalid(id: string, error: string | undefined) {
  return error ? { "aria-invalid": true, "aria-describedby": errorIdOf(id) } : {};
}

// The four fields of an Alistamiento, wired to React Hook Form.
export function BlankPreparationFields({ categories, register, control, errors }: BlankPreparationFieldsProps) {
  const id = useId();
  const ids = { category: `${id}-category`, quantity: `${id}-quantity`, date: `${id}-date`, by: `${id}-by` };
  const message = {
    category: errors.category?.message,
    quantity: errors.quantity?.message,
    date: errors.prep_date?.message,
    by: errors.prepared_by?.message,
  };

  return (
    <>
      <FormField id={ids.category} label="Categoría" error={message.category}>
        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger
                id={ids.category}
                ref={field.ref}
                onBlur={field.onBlur}
                className="w-full data-[size=default]:h-11"
                {...invalid(ids.category, message.category)}
              >
                <SelectValue placeholder="Sin elegir" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((category) => (
                  <SelectItem key={category} value={category}>
                    {category}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </FormField>
      <FormField id={ids.quantity} label="Cantidad" error={message.quantity}>
        <Input
          id={ids.quantity}
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          className="h-11 tabular-nums"
          {...invalid(ids.quantity, message.quantity)}
          {...register("quantity")}
        />
      </FormField>
      <FormField id={ids.date} label="Fecha" error={message.date}>
        <Input id={ids.date} type="date" className="h-11" {...invalid(ids.date, message.date)} {...register("prep_date")} />
      </FormField>
      <FormField id={ids.by} label="Alistado por" error={message.by}>
        <Input id={ids.by} autoComplete="off" className="h-11" {...invalid(ids.by, message.by)} {...register("prepared_by")} />
      </FormField>
    </>
  );
}
