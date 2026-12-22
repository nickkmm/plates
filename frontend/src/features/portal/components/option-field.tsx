import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

type OptionFieldProps = {
  id: string;
  legend: string;
  legendHidden?: boolean;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
};

export function OptionField({ id, legend, legendHidden = false, options, value, onChange, onBlur }: OptionFieldProps) {
  return (
    <fieldset className="min-w-0">
      <legend className={legendHidden ? "sr-only" : "mb-2 text-sm leading-none font-medium"}>{legend}</legend>
      <RadioGroup value={value} onValueChange={onChange} onBlur={onBlur} className="grid-cols-2" aria-label={legend}>
        {options.map((option) => (
          <Label
            key={option.value}
            htmlFor={`${id}-${option.value}`}
            className={cn(
              "min-h-11 cursor-pointer gap-2 rounded-lg border bg-card px-3 py-2",
              option.value === value ? "border-foreground ring-1 ring-foreground ring-inset" : "border-input hover:bg-muted",
            )}
          >
            <RadioGroupItem id={`${id}-${option.value}`} value={option.value} />
            {option.label}
          </Label>
        ))}
      </RadioGroup>
    </fieldset>
  );
}
