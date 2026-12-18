import { useState } from "react";
import { describedByOf, FormField } from "@/components/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Radix Select has no empty value, so this stands for "".
const NONE = "__none__";

type ChoiceFieldProps<Value extends string> = {
  id: string;
  label: string;
  /** The values as stored, shown as they are unless `labels` names them. */
  options: readonly Value[];
  labels?: Readonly<Record<Value, string>>;
  value: Value | "";
  onChange: (value: Value | "") => void;
  onBlur?: () => void;
  /** Adds an option for no value; without it the field starts unchosen. */
  noneLabel?: string;
  error?: string;
  /** A warning of a loaded draft, under the field; the error takes its place. */
  notice?: string;
  required?: boolean;
  disabled?: boolean;
};

// A labeled select of a closed vocabulary, 44px tall.
export function ChoiceField<Value extends string>({
  id, label, options, labels, value, onChange, onBlur, noneLabel, error, notice, required, disabled,
}: ChoiceFieldProps<Value>) {
  const [open, setOpen] = useState(false);
  const shown = value || (noneLabel ? NONE : "");

  return (
    <FormField id={id} label={label} error={error} notice={notice} required={required}>
      <Select
        open={open}
        onOpenChange={setOpen}
        value={shown}
        onValueChange={(next) => onChange(next === NONE ? "" : (next as Value))}
        disabled={disabled}
      >
        <SelectTrigger
          id={id}
          // Opening the list moves the focus into it: that isn't leaving the field.
          onBlur={() => {
            if (!open) onBlur?.();
          }}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedByOf(id, error, undefined, notice)}
          className="w-full min-w-0 data-[size=default]:h-11"
        >
          <SelectValue placeholder="Elegir" />
        </SelectTrigger>
        <SelectContent>
          {noneLabel && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {labels?.[option] ?? option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormField>
  );
}
