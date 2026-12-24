"use client";

import { Button } from "@/components/ui/button";

export default function SentPedidoError({ retry }: { retry: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-2xl font-semibold">No pudimos cargar el pedido</h1>
      <p className="text-muted-foreground">Revisa tu conexión e inténtalo de nuevo.</p>
      <Button type="button" variant="primary" onClick={() => retry()}>
        Reintentar
      </Button>
    </div>
  );
}
