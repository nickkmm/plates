"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function AccountPasswordError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-xl font-semibold">No pudimos cargar el cambio de contraseña</h1>
      <p className="text-muted-foreground">Revisa tu conexión e inténtalo de nuevo.</p>
      <Button type="button" variant="primary" onClick={() => retry()}>
        Reintentar
      </Button>
    </main>
  );
}
