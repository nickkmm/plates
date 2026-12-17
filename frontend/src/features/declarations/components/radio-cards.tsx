import type { Ref } from "react";
import { cn } from "cn";
import { errorIdOf } from "@/components/form-field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

type RadioCardsProps = {
  id: string;
  label: string;
  options: readonly { value: string; label: string }[];
  /** "" while nothing is chosen. */
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  ref?: Ref<HTMLButtonElement>;
  error?: string;
  /** Short options side by side. */
  inline?: boolean;
};

// A required question with one full-width touch row per answer.
export function RadioCards({ id, label, options, value, onChange, onBlur, ref, error, inline = false }: RadioCardsProps) {
  const labelId = `${id}-label`;

  return (
    <div className="flex flex-col gap-2">
      <p id={labelId} className="text-sm leading-normal font-medium first-letter:uppercase">
        {label}
      </p>
      <RadioGroup
        value={value}
        onValueChange={onChange}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) onBlur();
        }}
        required
        aria-labelledby={labelId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorIdOf(id) : undefined}
        className={cn(inline && "grid-cols-2")}
      >
        {options.map((option, position) => (
          <label
            key={option.value}
            htmlFor={`${id}-${option.value}`}
            className={cn(
              "flex min-h-12 items-center gap-3 rounded-lg border border-input bg-card px-3 py-2 leading-normal has-data-[state=checked]:border-foreground has-data-[state=checked]:font-medium",
              error && "border-danger",
            )}
          >
            <RadioGroupItem id={`${id}-${option.value}`} ref={position === 0 ? ref : undefined} value={option.value} />
            {option.label}
          </label>
        ))}
      </RadioGroup>
      {error && (
        <p id={errorIdOf(id)} className="text-sm leading-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
