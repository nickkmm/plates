import { Plate } from "@/components/plate";
import type { ProductionPlateSummary } from "@/features/production/schemas";
import { cn } from "@/lib/utils";

export const MAX_CARD_PLATES = 3;

function moreText(count: number): string {
  return count === 1 ? "y 1 placa más" : `y ${count} placas más`;
}

// The first plates of an order and how many more it has. A plate with no
// number yet shows its type.
export function CardPlates({ plates, size = "default" }: { plates: ProductionPlateSummary[]; size?: "default" | "lg" }) {
  if (plates.length === 0) return null;
  const shown = plates.slice(0, MAX_CARD_PLATES);
  const rest = plates.length - shown.length;
  const text = size === "lg" ? "text-lg" : "text-xs";
  return (
    <ul aria-label="Placas" className="flex flex-wrap items-center gap-1.5">
      {shown.map((plate, index) => (
        <li key={index}>
          {plate.plate_number ? (
            <Plate number={plate.plate_number} type={plate.plate_type} size={size} />
          ) : (
            <span className={cn("text-muted-foreground", text)}>{plate.plate_type}</span>
          )}
        </li>
      ))}
      {rest > 0 && <li className={cn("text-muted-foreground", text)}>{moreText(rest)}</li>}
    </ul>
  );
}
