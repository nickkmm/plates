import { SkeletonBlock } from "@/components/skeleton-variants";
import { Skeleton } from "@/components/ui/skeleton";
import { PedidoListSkeleton } from "@/features/customer-pedidos";

export default function CustomerPedidosLoading() {
  return (
    <div className="flex flex-col gap-6">
      <div aria-hidden="true" className="flex flex-col gap-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton aria-hidden="true" className="h-11 w-full max-w-md" />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
        <PedidoListSkeleton />
        <SkeletonBlock label="Cargando el pedido" className="hidden lg:flex" />
      </div>
    </div>
  );
}
