import { describedByOf, FormField } from "@/components/form-field";
import { PlateInput } from "@/components/plate-input";

type PlateNumberFieldProps = {
  id: string;
  label: string;
  value: string;
  plateType: string;
  error?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
};

export function PlateNumberField({ id, label, value, plateType, error, onChange, onBlur }: PlateNumberFieldProps) {
  return (
    <FormField id={id} label={label} error={error} required>
      <PlateInput
        id={id}
        value={value}
        plateType={plateType}
        onChange={onChange}
        onBlur={onBlur}
        aria-required
        aria-invalid={error ? true : undefined}
        aria-describedby={describedByOf(id, error)}
      />
    </FormField>
  );
}
