import { RotateCcwIcon } from "lucide-react";
import Link from "next/link";
import type { PortalPedido } from "@/features/portal/schemas";

export function ReturnedBannerList({ pedidos }: { pedidos: PortalPedido[] }) {
  if (pedidos.length === 0) return null;
  return (
    <ul aria-label="Pedidos devueltos" className="flex flex-col gap-2">
      {pedidos.map((pedido) => (
        <li
          key={pedido.id}
          className="flex items-start gap-2 rounded-lg border border-warning bg-warning-tint px-3 py-2.5 text-sm leading-normal"
        >
          <RotateCcwIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>
            El pedido {pedido.number} fue devuelto para corregir.{" "}
            <Link
              href={`/portal/sent/${pedido.id}`}
              aria-label={`Corregir pedido ${pedido.number}`}
              className="relative rounded-sm font-semibold underline underline-offset-4 outline-none after:absolute after:-inset-3 after:content-[''] focus-visible:outline-3 focus-visible:outline-ring"
            >
              Corregir pedido
            </Link>
          </span>
        </li>
      ))}
    </ul>
  );
}
