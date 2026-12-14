import { Plate } from "@/components/plate";
import { StatusBadge } from "@/components/status-badge";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Missing } from "@/features/production/components/detail-list";
import type { ProductionPlate } from "@/features/production/schemas";
import { cn } from "@/lib/utils";

const COLUMNS = ["Tipo", "Placa", "Cantidad", "Ciudad", "Material", "Motivo", "Marca del vehículo", "Placa anulada"];

function PlateNumber({ plate }: { plate: ProductionPlate }) {
  if (!plate.plate_number) return <Missing />;
  if (!plate.plate_to) return <Plate number={plate.plate_number} type={plate.plate_type} />;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Plate number={plate.plate_number} type={plate.plate_type} />
      <span aria-hidden="true">–</span>
      <span className="sr-only">a</span>
      <Plate number={plate.plate_to} type={plate.plate_type} />
    </span>
  );
}

// Every plate of the order, voided ones included and marked "Anulada". The
// table scrolls sideways inside its frame on a narrow screen.
export function OrderPlatesTable({ plates }: { plates: ProductionPlate[] }) {
  if (plates.length === 0) return <p className="text-sm text-muted-foreground">Este pedido no tiene placas</p>;
  return (
    // A focusable region, so the keyboard can scroll it sideways.
    <div
      role="region"
      aria-label="Placas del pedido, desplázate para ver todas las columnas"
      tabIndex={0}
      className="overflow-x-auto rounded-lg border outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <table aria-label="Placas del pedido" className="w-full text-sm">
        <TableHeader>
          <TableRow>
            {COLUMNS.map((column) => (
              <TableHead key={column} className={cn("whitespace-nowrap", column === "Cantidad" && "text-right")}>
                {column}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {plates.map((plate) => (
            <TableRow key={plate.id} data-voided={plate.is_voided || undefined} className={cn(plate.is_voided && "bg-danger-tint/40")}>
              <TableCell className="whitespace-nowrap">
                <span className="flex flex-col items-start gap-1">
                  {plate.plate_type}
                  {plate.is_voided && <StatusBadge tone="danger" label="Anulada" />}
                </span>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <PlateNumber plate={plate} />
              </TableCell>
              <TableCell className="text-right tabular-nums">{plate.quantity}</TableCell>
              <TableCell>{plate.city || <Missing />}</TableCell>
              <TableCell className="whitespace-nowrap">{plate.material || <Missing />}</TableCell>
              <TableCell>{plate.reason || <Missing />}</TableCell>
              <TableCell>{plate.vehicle_brand || <Missing />}</TableCell>
              <TableCell>{plate.is_plate_annulled ? "Sí" : "No"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </table>
    </div>
  );
}
