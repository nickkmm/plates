import { LineRow } from "@/features/portal/components/line-row";
import type { PedidoLine } from "@/features/portal/schemas";

export function LineList({ lines, onFailure }: { lines: PedidoLine[]; onFailure: (message: string | null) => void }) {
  return (
    <ul aria-label="Placas de tu pedido" className="flex flex-col">
      {lines.map((line) => (
        <LineRow key={line.id} line={line} onFailure={onFailure} />
      ))}
    </ul>
  );
}
