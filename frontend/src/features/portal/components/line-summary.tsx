import { Plate } from "@/components/plate";
import type { PedidoLine } from "@/features/portal/schemas";

export function LineSummary({ line }: { line: PedidoLine }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        {line.plate_number && <Plate number={line.plate_number} type={line.plate_type} />}
        {line.line_type === "rango" && line.plate_to && (
          <>
            <span className="text-sm text-muted-foreground">a</span>
            <Plate number={line.plate_to} type={line.plate_type} />
          </>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        {line.plate_type}, {line.quantity === 1 ? "1 placa" : `${line.quantity} placas`}, {line.city}
      </p>
      {line.warnings.map((warning) => (
        <p key={warning} className="text-sm text-warning">
          {warning}
        </p>
      ))}
    </div>
  );
}
