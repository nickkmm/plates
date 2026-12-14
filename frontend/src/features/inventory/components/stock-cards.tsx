import { Skeleton } from "@/components/ui/skeleton";
import { OrnamentalCard } from "@/features/inventory/components/ornamental-card";
import { StockCard } from "@/features/inventory/components/stock-card";
import type { InventoryMaterial } from "@/features/inventory/schemas";

type StockCardsProps = {
  items: InventoryMaterial[];
  ornamentalCount: number;
  loading?: boolean;
};

// The row of stock cards: one per material, in the API's order, then ORNAMENTAL.
export function StockCards({ items, ornamentalCount, loading = false }: StockCardsProps) {
  if (loading) {
    return (
      <div role="status" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <span className="sr-only">Cargando inventario</span>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} aria-hidden="true" className="h-64 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((material) => (
        <StockCard key={material.category} material={material} />
      ))}
      <OrnamentalCard count={ornamentalCount} />
    </div>
  );
}
