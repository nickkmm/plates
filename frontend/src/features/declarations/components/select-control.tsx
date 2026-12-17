"use client";

import { type Ref, useState } from "react";
import { errorIdOf, FormField } from "@/components/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type SelectControlProps = {
  id: string;
  label: string;
  /** Shown as stored. */
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  ref?: Ref<HTMLButtonElement>;
  error?: string;
};

// A labeled, required select of a closed vocabulary with its error under it.
export function SelectControl({ id, label, options, value, onChange, onBlur, ref, error }: SelectControlProps) {
  const [open, setOpen] = useState(false);

  return (
    <FormField id={id} label={label} error={error}>
      <Select value={value} onValueChange={onChange} open={open} onOpenChange={setOpen} required>
        <SelectTrigger
          id={id}
          ref={ref}
          // Opening the list moves the focus into it; that is not leaving the field.
          onBlur={() => {
            if (!open) onBlur();
          }}
          className="w-full text-base data-[size=default]:h-11 md:text-sm"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorIdOf(id) : undefined}
        >
          <SelectValue placeholder="Sin elegir" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option} value={option} className="min-h-11 text-base md:text-sm">
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}
