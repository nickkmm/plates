import { Button } from "@/components/ui/button";
import { OwnershipCardFields } from "@/features/declarations/components/ownership-card-fields";
import type { DeclarationRules } from "@/features/declarations/schemas";

type OwnershipCardProps = {
  /** From 0; the title counts from 1. */
  position: number;
  rules: DeclarationRules;
  /** Absent when it is the only card: a declaration has at least one. */
  onRemove?: () => void;
};

export function cardTitleId(position: number): string {
  return `card-title-${position}`;
}

export function OwnershipCard({ position, rules, onRemove }: OwnershipCardProps) {
  const title = `Tarjeta de propiedad ${position + 1}`;

  return (
    <section aria-labelledby={cardTitleId(position)} className="flex flex-col gap-5 rounded-xl border bg-card p-4">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h3 id={cardTitleId(position)} tabIndex={-1} className="text-base leading-tight outline-none">
          {title}
        </h3>
        {onRemove && (
          <Button type="button" variant="ghost" aria-label={`Quitar tarjeta de propiedad ${position + 1}`} onClick={onRemove}>
            Quitar
          </Button>
        )}
      </div>
      <OwnershipCardFields position={position} rules={rules} />
    </section>
  );
}
