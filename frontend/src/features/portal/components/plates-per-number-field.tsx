import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { type LineDraft, PLATES_PER_NUMBER } from "@/features/portal/schemas";

type PlatesPerNumberFieldProps = {
  id: string;
  value: LineDraft["plates_per_number"];
  onChange: (value: string) => void;
  onBlur: () => void;
};

export function PlatesPerNumberField({ id, value, onChange, onBlur }: PlatesPerNumberFieldProps) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Placas por carro</legend>
      <RadioGroup value={value} onValueChange={onChange} onBlur={onBlur} className="flex gap-6" aria-label="Placas por carro">
        {PLATES_PER_NUMBER.map((plates) => (
          <div key={plates} className="flex min-h-11 items-center gap-2">
            <RadioGroupItem id={`${id}-${plates}`} value={plates} />
            <Label htmlFor={`${id}-${plates}`}>{plates}</Label>
          </div>
        ))}
      </RadioGroup>
    </fieldset>
  );
}
