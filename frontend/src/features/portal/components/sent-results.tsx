import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { SentPedidoList } from "@/features/portal/components/sent-pedido-list";
import type { PortalPedido } from "@/features/portal/schemas";

type SentResultsProps = { pedidos: PortalPedido[]; plate: string; onClear: () => void };

export function SentResults({ pedidos, plate, onClear }: SentResultsProps) {
  if (pedidos.length > 0) return <SentPedidoList pedidos={pedidos} />;
  if (plate) {
    return (
      <EmptyState
        message={`Ningún pedido tiene la placa ${plate}.`}
        action={
          <Button type="button" variant="ghost" onClick={onClear}>
            Ver todos los pedidos
          </Button>
        }
      />
    );
  }
  return (
    <EmptyState
      message="Aún no has enviado pedidos."
      action={
        <Button asChild variant="primary">
          <Link href="/portal">Ir a Mi pedido</Link>
        </Button>
      }
    />
  );
}
