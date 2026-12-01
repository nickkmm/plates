"use client";

import { useId, type ComponentProps } from "react";
import { Plate } from "@/components/plate";
import { Input } from "@/components/ui/input";
import { normalizePlate } from "@/lib/format";
import { cn } from "@/lib/utils";

type PlateInputProps = Omit<
  ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type"
> & {
  /** The normalized plate number. */
  value: string;
  /** Always receives the normalized value: "abc 123" -> "ABC123". */
  onChange: (value: string) => void;
  /** The error message for a value, or null when it is valid. */
  validate?: (value: string) => string | null;
  /** The plate type the preview is drawn with; empty draws the neutral style. */
  plateType?: string;
};

// A plate number field. It normalizes as you type (uppercase, no spaces or
// dashes), shows the screen's validation message under the field, and draws
// a valid value as the real plate. The plate rules come from the screen.
export function PlateInput({
  value,
  onChange,
  validate,
  plateType,
  className,
  "aria-describedby": describedBy,
  ...props
}: PlateInputProps) {
  const errorId = useId();
  const error = value && validate ? validate(value) : null;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          {...props}
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={value}
          onChange={(event) => onChange(normalizePlate(event.target.value))}
          aria-invalid={error ? true : props["aria-invalid"]}
          aria-describedby={[describedBy, error && errorId].filter(Boolean).join(" ") || undefined}
          className={cn("h-11 w-40 font-mono uppercase", className)}
        />
        {value && !error && <Plate number={value} type={plateType ?? ""} />}
      </div>
      {error && (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
