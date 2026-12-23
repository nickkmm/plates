import { SkeletonText } from "@/components/skeleton-variants";

export function SentListSkeleton() {
  return (
    <div className="px-4 py-5" aria-busy="true">
      <SkeletonText lines={6} label="Cargando tus pedidos" />
    </div>
  );
}
