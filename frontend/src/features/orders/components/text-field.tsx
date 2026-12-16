import type { ComponentProps, ReactNode } from "react";
import { describedByOf, FormField } from "@/components/form-field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type TextFieldProps = Omit<ComponentProps<typeof Input>, "id" | "value" | "onChange"> & {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  /** A warning under the field that blocks nothing, in an element with this id. */
  warning?: { id: string; node: ReactNode };
};

// A labeled text (or date, email, number) field of the order, 44px tall, with
// its error or hint and, under them, its warning. A locked value is read-only.
export function TextField({
  id, label, value, onChange, error, hint, warning, required, readOnly, className, ...props
}: TextFieldProps) {
  const describedBy = [describedByOf(id, error, hint), warning?.id].filter(Boolean).join(" ");
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <FormField id={id} label={label} error={error} hint={hint} required={required}>
        <Input
          autoComplete="off"
          {...props}
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          readOnly={readOnly}
          // A value that can't be changed here is no stop on the way to the next one.
          tabIndex={readOnly ? -1 : undefined}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cn("h-11", readOnly && "bg-muted", className)}
        />
      </FormField>
      {warning?.node}
    </div>
  );
}
