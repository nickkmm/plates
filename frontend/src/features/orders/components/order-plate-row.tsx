import { Plate } from "@/components/plate";
import { StatusBadge, type StatusTone } from "@/components/status-badge";
import { type OrderPlate, plateFlags } from "@/features/orders/schemas";
import { formatCurrency } from "@/lib/format";

const FLAG_TONES: Record<string, StatusTone> = { Anulada: "danger", "Posible duplicado": "warning" };

// One plate of the order: the plate (or its range), its type, city, quantity,
// unit price and flags. A plate with no number shows its type.
export function OrderPlateRow({ plate }: { plate: OrderPlate }) {
  const flags = plateFlags(plate);
  const details = [
    plate.plate_type,
    plate.city,
    `Cantidad ${plate.quantity}`,
    plate.unit_price === null ? "Sin tarifa" : formatCurrency(plate.unit_price),
  ].filter(Boolean);

  return (
    <li className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {plate.plate_number ? (
          <Plate number={plate.plate_number} type={plate.plate_type} />
        ) : (
          <span className="text-sm font-medium text-foreground">{plate.plate_type}</span>
        )}
        {plate.plate_to && (
          <>
            <span className="text-sm text-muted-foreground">hasta</span>
            <Plate number={plate.plate_to} type={plate.plate_type} />
          </>
        )}
        {flags.map((flag) => (
          <StatusBadge key={flag} tone={FLAG_TONES[flag] ?? "neutral"} label={flag} />
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{details.join(", ")}</p>
    </li>
  );
}
