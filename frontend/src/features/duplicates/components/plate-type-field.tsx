import { useState } from "react";
import { describedByOf, FormField } from "@/components/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type PlateTypeFieldProps = {
  id: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  error?: string;
  disabled: boolean;
  triggerRef: (element: HTMLButtonElement | null) => void;
};

// The Tipo select of the edit form, 44px tall.
export function PlateTypeField({ id, options, value, onChange, onBlur, error, disabled, triggerRef }: PlateTypeFieldProps) {
  const [open, setOpen] = useState(false);
  return (
    <FormField id={id} label="Tipo" error={error}>
      <Select open={open} onOpenChange={setOpen} value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger
          id={id}
          ref={triggerRef}
          // Opening the list moves the focus into it: that isn't leaving the field.
          onBlur={() => {
            if (!open) onBlur();
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedByOf(id, error)}
          className="w-full min-w-0 data-[size=default]:h-11"
        >
          <SelectValue placeholder="Elegir" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}
