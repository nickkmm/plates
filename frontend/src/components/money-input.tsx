"use client";

import type { ChangeEvent, ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { formatMoneyInput, parseMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

type MoneyInputProps = Omit<
  ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type" | "inputMode"
> & {
  /** Whole pesos; null while the field is empty. */
  value: number | null;
  onChange: (value: number | null) => void;
};

// Index in `text` just after its first `digits` digits.
function caretAfterDigits(text: string, digits: number): number {
  let seen = 0;
  for (let index = 0; index < text.length; index++) {
    if (seen === digits) return index;
    if (/\d/.test(text[index])) seen++;
  }
  return text.length;
}

// A peso amount typed with its thousands dots ("130.000"). It accepts only
// digits, so no cents and no sign, and keeps the caret on the same digit when
// the dots move. The rest of the props reach the <input>, so it works with
// React Hook Form's field and Controller.
export function MoneyInput({ value, onChange, className, ...props }: MoneyInputProps) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const typed = input.value;
    const caret = input.selectionStart ?? typed.length;
    const digitsBefore = typed.slice(0, caret).replace(/\D/g, "").length;
    const next = parseMoney(typed);
    const text = formatMoneyInput(next);

    input.value = text;
    const position = caretAfterDigits(text, digitsBefore);
    input.setSelectionRange(position, position);
    if (next !== value) onChange(next);
  };

  return (
    <div className="relative w-full">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground"
      >
        $
      </span>
      <Input
        {...props}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={formatMoneyInput(value)}
        onChange={handleChange}
        className={cn("h-11 pl-7 tabular-nums", className)}
      />
    </div>
  );
}
