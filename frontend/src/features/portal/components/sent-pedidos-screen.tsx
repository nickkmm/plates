"use client";

import { parseAsString, useQueryState } from "nuqs";
import { useSentPedidos } from "@/features/portal/api/use-sent-pedidos";
import { LoadFailed } from "@/features/portal/components/load-failed";
import { PlateSearch } from "@/features/portal/components/plate-search";
import { SentListSkeleton } from "@/features/portal/components/sent-list-skeleton";
import { SentResults } from "@/features/portal/components/sent-results";
import { normalizePlate } from "@/lib/format";

const MSG_LOAD_FAILED = "No pudimos cargar tus pedidos. Revisa tu conexión e inténtalo de nuevo.";

export function SentPedidosScreen() {
  const [urlPlate, setUrlPlate] = useQueryState("plate", parseAsString.withDefault("").withOptions({ history: "push" }));
  const plate = normalizePlate(urlPlate);
  const pedidos = useSentPedidos(plate);
  const refused = pedidos.error?.code === "invalid_filter" ? pedidos.error.message : null;

  function handleSearch(next: string) {
    void setUrlPlate(next || null);
  }

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6 lg:max-w-[1080px]">
      <h1 className="text-2xl leading-tight font-semibold">Enviados</h1>
      <PlateSearch plate={plate} onSearch={handleSearch} />
      <p role="status" className="sr-only">
        {plate && pedidos.data ? `Resultados de ${plate}: ${pedidos.data.length}` : ""}
      </p>
      {pedidos.isError && !pedidos.data ? (
        <LoadFailed message={refused ?? MSG_LOAD_FAILED} onRetry={() => pedidos.refetch()} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          {pedidos.data ? (
            <SentResults pedidos={pedidos.data} plate={plate} onClear={() => handleSearch("")} />
          ) : (
            <SentListSkeleton />
          )}
        </div>
      )}
    </div>
  );
}
