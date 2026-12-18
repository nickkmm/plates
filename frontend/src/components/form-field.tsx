import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

type FormFieldProps = {
  /** The control's id; its error is `<id>-error` and its hint `<id>-hint`. */
  id: string;
  label: string;
  error?: string;
  /** A line of help under the control; the error takes its place while there is one. */
  hint?: string;
  /** A warning that blocks nothing, in place of the hint; the error takes its place too. */
  notice?: string;
  /** Marks the label; the control carries its own required or aria-required. */
  required?: boolean;
  /** The control, with aria-describedby={describedByOf(id, error, hint)}. */
  children: ReactNode;
};

export function errorIdOf(id: string): string {
  return `${id}-error`;
}

export function hintIdOf(id: string): string {
  return `${id}-hint`;
}

export function noticeIdOf(id: string): string {
  return `${id}-notice`;
}

/** The control's aria-describedby: its error while there is one, else its notice, else its hint. */
export function describedByOf(id: string, error?: string, hint?: string, notice?: string): string | undefined {
  if (error) return errorIdOf(id);
  if (notice) return noticeIdOf(id);
  return hint ? hintIdOf(id) : undefined;
}

// A label, its control and, under it, the control's error, notice or hint.
export function FormField({ id, label, error, hint, notice, required = false, children }: FormFieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className={required ? "gap-1" : undefined}>
        {label}
        {required && <span aria-hidden="true">*</span>}
      </Label>
      {children}
      {error ? (
        <p id={errorIdOf(id)} className="text-sm leading-normal text-danger">
          {error}
        </p>
      ) : notice ? (
        <p id={noticeIdOf(id)} className="text-sm leading-normal text-warning">
          {notice}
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
