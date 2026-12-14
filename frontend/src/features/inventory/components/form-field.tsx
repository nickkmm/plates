import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

type FormFieldProps = {
  /** The control's id; its error is `<id>-error`. */
  id: string;
  label: string;
  error?: string;
  /** The control, with aria-describedby={errorIdOf(id)} when there is an error. */
  children: ReactNode;
};

export function errorIdOf(id: string): string {
  return `${id}-error`;
}

// A label, its control and the control's error under it.
export function FormField({ id, label, error, children }: FormFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p id={errorIdOf(id)} className="text-sm leading-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
