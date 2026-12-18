import { EmptyState } from "@/components/empty-state";
import { TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlateLookupRows } from "@/features/orders/components/plate-lookup-rows";
import { type PlateLookup, plateLookupSummary } from "@/features/orders/schemas";

type PlateLookupResultsProps = {
  fileName: string;
  items: PlateLookup[];
  onOpenOrder: (orderId: number) => void;
};

// What the lookup found: a line naming the file, then one group of rows per
// plate, in the file's order.
export function PlateLookupResults({ fileName, items, onOpenOrder }: PlateLookupResultsProps) {
  if (items.length === 0) return <EmptyState message="El archivo no tiene placas para revisar. Sube otro pedido." />;

  return (
    <section aria-label="Resultado de la búsqueda" className="flex flex-col gap-3">
      <p className="text-sm break-words text-foreground">{plateLookupSummary(items.length, fileName)}</p>
      <div className="overflow-x-auto rounded-lg border">
        <table aria-label="Placas del archivo" className="w-full text-sm">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Placa</TableHead>
              <TableHead>Pedidos</TableHead>
              <TableHead>Producción</TableHead>
            </TableRow>
          </TableHeader>
          {items.map((item, index) => (
            // A pedido can list the same plate twice: the index keeps the keys apart.
            <PlateLookupRows key={`${index}-${item.plate_number}`} item={item} onOpenOrder={onOpenOrder} />
          ))}
        </table>
      </div>
    </section>
  );
}
