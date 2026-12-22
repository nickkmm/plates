import { LineRow } from "@/features/portal/components/line-row";
import type { PedidoLine } from "@/features/portal/schemas";

export function LineList({ lines }: { lines: PedidoLine[] }) {
  return (
    <ul aria-label="Placas de tu pedido" className="flex flex-col">
      {lines.map((line) => (
        <LineRow key={line.id} line={line} />
      ))}
    </ul>
  );
}
