import type { Ref } from "react";
import type { EditLineHandle } from "@/features/portal/components/edit-line-form";
import { LineRow } from "@/features/portal/components/line-row";
import type { PedidoLine } from "@/features/portal/schemas";

type LineListProps = {
  lines: PedidoLine[];
  editingRef?: Ref<EditLineHandle>;
  onFailure: (message: string | null) => void;
};

export function LineList({ lines, editingRef, onFailure }: LineListProps) {
  return (
    <ul aria-label="Placas de tu pedido" className="flex flex-col">
      {lines.map((line) => (
        <LineRow key={line.id} line={line} editingRef={editingRef} onFailure={onFailure} />
      ))}
    </ul>
  );
}
