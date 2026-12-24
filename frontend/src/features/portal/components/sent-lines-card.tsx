import { LineSummary } from "@/features/portal/components/line-summary";
import type { PedidoLine } from "@/features/portal/schemas";

export function SentLinesCard({ lines }: { lines: PedidoLine[] }) {
  return (
    <section aria-labelledby="sent-lines-title" className="rounded-lg border border-border bg-card">
      <h2 id="sent-lines-title" className="border-b border-border px-4 py-4 text-lg leading-tight font-semibold">
        Placas
      </h2>
      <ul aria-labelledby="sent-lines-title">
        {lines.map((line) => (
          <li key={line.id} className="border-b border-border px-4 py-3 last:border-b-0">
            <LineSummary line={{ ...line, warnings: [] }} />
          </li>
        ))}
      </ul>
    </section>
  );
}
