import { RotateCcwIcon } from "lucide-react";

export function ReturnNote({ note }: { note: string | null }) {
  return (
    <section
      aria-label="Qué corregir"
      className="flex items-start gap-2 rounded-lg border border-warning bg-warning-tint px-3 py-2.5 text-sm leading-normal"
    >
      <RotateCcwIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
      <div className="min-w-0">
        <p className="font-semibold">INGSE te devolvió este pedido. Corrígelo y reenvíalo.</p>
        {note && <p className="break-words whitespace-pre-line">{note}</p>}
      </div>
    </section>
  );
}
