import { SkeletonBlock } from "@/components/skeleton-variants";

export function SentPedidoSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <SkeletonBlock label="Cargando el pedido" />
      <SkeletonBlock />
    </div>
  );
}
