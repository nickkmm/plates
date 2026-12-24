import Link from "next/link";
import { Button } from "@/components/ui/button";

export function SentPedidoNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-2xl font-semibold">No encontramos este pedido.</h1>
      <p className="text-muted-foreground">Búscalo en la lista de pedidos enviados.</p>
      <Button asChild variant="primary">
        <Link href="/portal/sent">Ver enviados</Link>
      </Button>
    </div>
  );
}
