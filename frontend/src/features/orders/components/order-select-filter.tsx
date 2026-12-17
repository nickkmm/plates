"use client";

import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL = "__all__";

type OrderSelectFilterProps<T extends string> = {
  label: string;
  /** The option that clears the filter. */
  allLabel: string;
  options: readonly { value: T; label: string }[];
  value: T | null;
  onChange: (value: T | null) => void;
};

// One closed-vocabulary filter with a visible label and an "all" option.
export function OrderSelectFilter<T extends string>({ label, allLabel, options, value, onChange }: OrderSelectFilterProps<T>) {
  const id = useId();
  return (
    <div className="flex w-full flex-col gap-2 sm:w-52">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value ?? ALL} onValueChange={(next) => onChange(next === ALL ? null : (next as T))}>
        <SelectTrigger id={id} className="w-full data-[size=default]:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{allLabel}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
