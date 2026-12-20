"use client";

import { useState } from "react";
import { describedByOf, FormField } from "@/components/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PLATE_TYPES } from "@/lib/plate-values";

type PlateTypeFieldProps = {
  id: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
};

export function PlateTypeField({ id, value, error, onChange, onBlur }: PlateTypeFieldProps) {
  const [open, setOpen] = useState(false);

  return (
    <FormField id={id} label="Tipo de placa" error={error} required>
      <Select open={open} onOpenChange={setOpen} value={value} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          onBlur={() => {
            if (!open) onBlur();
          }}
          aria-required
          aria-invalid={error ? true : undefined}
          aria-describedby={describedByOf(id, error)}
          className="w-full min-w-0 data-[size=default]:h-11"
        >
          <SelectValue placeholder="Elegir" />
        </SelectTrigger>
        <SelectContent>
          {PLATE_TYPES.map((type) => (
            <SelectItem key={type} value={type}>
              {type}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}
