import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { REVIEW_TYPE_LABELS, REVIEW_TYPES, type ReviewType } from "@/features/duplicates/cases";
import { formatNumber } from "@/lib/format";

const ALL = "all";

type TypeFilterProps = {
  value: ReviewType | null;
  counts: Partial<Record<ReviewType, number>>;
  onChange: (value: ReviewType | null) => void;
};

export function TypeFilter({ value, counts, onChange }: TypeFilterProps) {
  const present = REVIEW_TYPES.filter((type) => counts[type] || type === value);
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="review-type">Tipo de caso</Label>
      <Select value={value ?? ALL} onValueChange={(next) => onChange(REVIEW_TYPES.find((type) => type === next) ?? null)}>
        <SelectTrigger id="review-type" className="w-full min-w-0 data-[size=default]:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todos</SelectItem>
          {present.map((type) => (
            <SelectItem key={type} value={type}>
              {REVIEW_TYPE_LABELS[type]} ({formatNumber(counts[type] ?? 0)})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
