"use client";

import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/features/shell";

export default function CustomerPedidosError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <StatusMessage
      title="No pudimos cargar los pedidos de clientes"
      message="Revisa tu conexión e inténtalo de nuevo."
      action={
        <Button variant="primary" onClick={() => retry()}>
          Reintentar
        </Button>
      }
    />
  );
}
