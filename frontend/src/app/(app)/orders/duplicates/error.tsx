"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/features/shell";

// Inside the shell: the error is logged, never shown.
export default function DuplicatesError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusMessage
      title="No pudimos cargar los posibles duplicados"
      message="Revisa tu conexión e inténtalo de nuevo."
      action={<Button variant="primary" onClick={() => retry()}>Reintentar</Button>}
    />
  );
}
