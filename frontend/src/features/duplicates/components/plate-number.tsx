import { Plate } from "@/components/plate";
import type { CollidingPlate } from "@/features/duplicates/schemas";

// The longest number that fits a comparison column at 375px drawn large.
const LARGE_MAX = 7;

// A plate's number drawn as the plate, or "Sin número".
export function PlateNumber({ plate, large = false }: { plate: CollidingPlate; large?: boolean }) {
  const { plate_number: number, plate_type: type } = plate;
  if (!number) return <span className="text-sm text-muted-foreground">Sin número</span>;
  return <Plate number={number} type={type} size={large && number.length <= LARGE_MAX ? "lg" : "default"} />;
}
