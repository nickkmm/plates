"use client";

import { parseAsStringLiteral, useQueryStates } from "nuqs";
import { useId } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { useInventory } from "@/features/inventory/api/use-inventory";
import { BlankPreparationPanel } from "@/features/inventory/components/blank-preparation-panel";
import { BlankPreparationsTable } from "@/features/inventory/components/blank-preparations-table";
import { StockCards } from "@/features/inventory/components/stock-cards";

const URL_STATE = { registrar: parseAsStringLiteral(["1"] as const) };

// /inventory: the stock of each material and the newest Alistamientos. The
// open form (?registrar=1) lives in the URL, so a reload keeps it open.
export function InventoryView() {
  const [{ registrar }, setParams] = useQueryStates(URL_STATE);
  const inventory = useInventory();
  const data = inventory.data;
  const tableTitleId = useId();
  const openForm = () => void setParams({ registrar: "1" });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Inventario"
        description="Disponible es lo alistado menos lo consumido."
        actions={
          <Button variant="primary" onClick={openForm}>
            Registrar alistamiento
          </Button>
        }
      />
      {!inventory.isError && (
        <StockCards items={data?.items ?? []} ornamentalCount={data?.ornamental_count ?? 0} loading={inventory.isPending} />
      )}
      <section aria-labelledby={tableTitleId} className="flex flex-col gap-3">
        <h2 id={tableTitleId} className="text-lg font-semibold text-foreground">
          Alistamientos recientes
        </h2>
        <BlankPreparationsTable
          preparations={data?.recent_blank_preparations ?? []}
          loading={inventory.isPending}
          error={inventory.error?.message ?? null}
          onRetry={() => void inventory.refetch()}
          onRegister={openForm}
        />
      </section>
      <BlankPreparationPanel
        open={registrar !== null}
        onClose={() => void setParams({ registrar: null })}
        categories={data?.categories ?? []}
      />
    </div>
  );
}
