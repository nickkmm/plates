import { CheckIcon, XIcon } from "lucide-react";
import { type KeyboardEvent, useId, useState } from "react";
import { KeyboardHint } from "@/components/keyboard-hint";
import { MoneyInput } from "@/components/money-input";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type PriceEditorProps = {
  plateType: string;
  /** The stored price the field starts with; null is an empty field. */
  initial: number | null;
  saving?: boolean;
  error?: string | null;
  onSave: (value: number | null) => void;
  onCancel: () => void;
  /** The user typed: the screen clears the field's error. */
  onInput?: () => void;
  /** Focus left the editor: the screen checks the typed value. */
  onCheck?: (value: number | null) => void;
};

// The price cell in edit mode: the field in the same box as the shown price,
// then Guardar and Cancelar in the slot of the edit button. Enter saves and
// Esc cancels; while saving every control is disabled.
export function PriceEditor({
  plateType,
  initial,
  saving = false,
  error,
  onSave,
  onCancel,
  onInput,
  onCheck,
}: PriceEditorProps) {
  const [value, setValue] = useState(initial);
  const errorId = useId();

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (saving) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    } else if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      event.preventDefault();
      onSave(value);
    }
  };

  return (
    <div
      className="flex w-48 flex-col gap-1 md:w-60"
      onKeyDown={handleKeyDown}
      onBlur={(event) => {
        // Moving to Guardar or Cancelar is still editing.
        if (!event.currentTarget.contains(event.relatedTarget)) onCheck?.(value);
      }}
    >
      <div className="flex items-center gap-1">
        <div className="w-24 md:w-36">
          <MoneyInput
            aria-label={`Precio de ${plateType}`}
            value={value}
            onChange={(next) => {
              setValue(next);
              onInput?.();
            }}
            disabled={saving}
            autoFocus
            onFocus={(event) => event.currentTarget.select()}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="text-right"
          />
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="primary" size="icon" aria-label="Guardar" loading={saving} onClick={() => onSave(value)}>
              {!saving && <CheckIcon aria-hidden="true" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            Guardar <KeyboardHint keys="Enter" />
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Cancelar" disabled={saving} onClick={onCancel}>
              <XIcon aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            Cancelar <KeyboardHint keys="Esc" />
          </TooltipContent>
        </Tooltip>
      </div>
      {error && (
        <p id={errorId} className="text-sm whitespace-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
