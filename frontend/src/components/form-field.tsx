import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

type FormFieldProps = {
  /** The control's id; its error is `<id>-error` and its hint `<id>-hint`. */
  id: string;
  label: string;
  error?: string;
  /** A line of help under the control; the error takes its place while there is one. */
  hint?: string;
  /** The control, with aria-describedby={describedByOf(id, error, hint)}. */
  children: ReactNode;
};

export function errorIdOf(id: string): string {
  return `${id}-error`;
}

export function hintIdOf(id: string): string {
  return `${id}-hint`;
}

/** The control's aria-describedby: its error while there is one, else its hint. */
export function describedByOf(id: string, error?: string, hint?: string): string | undefined {
  if (error) return errorIdOf(id);
  return hint ? hintIdOf(id) : undefined;
}

// A label, its control and, under it, the control's error or its hint.
export function FormField({ id, label, error, hint, children }: FormFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={errorIdOf(id)} className="text-sm leading-normal text-danger">
          {error}
        </p>
      ) : (
        hint && (
          <p id={hintIdOf(id)} className="text-sm leading-normal text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
