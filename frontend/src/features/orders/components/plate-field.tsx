import type { ReactNode } from "react";
import { describedByOf, FormField } from "@/components/form-field";
import { PlateInput } from "@/components/plate-input";
import { TextField } from "@/features/orders/components/text-field";
import type { DraftLine } from "@/features/orders/draft-schema";
import { checksPlateFormat, plateExample, validatePlate } from "@/features/orders/line-rules";

type PlateFieldProps = {
  id: string;
  label: string;
  line: Pick<DraftLine, "line_type" | "plate_type">;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  warning?: { id: string; node: ReactNode };
};

// One plate number of a line, drawn as the real plate once its format is
// right. A sample takes any text, so it is a plain field.
export function PlateField({
  id, label, line, value, onChange, onBlur, error, required, disabled, warning,
}: PlateFieldProps) {
  if (!checksPlateFormat(line.line_type)) {
    return <TextField {...{ id, label, value, onChange, onBlur, error, required, disabled, warning }} />;
  }
  return (
    <div className="flex flex-col gap-2">
      <FormField id={id} label={label} error={error} required={required}>
        <PlateInput
          id={id}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          plateType={line.plate_type}
          preview={validatePlate(value, line.plate_type) === null}
          placeholder={plateExample(line.plate_type)}
          disabled={disabled}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={[describedByOf(id, error), warning?.id].filter(Boolean).join(" ") || undefined}
          className="w-36"
        />
      </FormField>
      {warning?.node}
    </div>
  );
}
