"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-xl font-semibold">No pudimos cargar esta página</h1>
      <p className="text-muted-foreground">Revisa tu conexión e inténtalo de nuevo.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="rounded-full bg-primary px-5 py-2 text-primary-foreground"
      >
        Reintentar
      </button>
    </main>
  );
}
