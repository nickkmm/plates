import { SkeletonBlock } from "@/components/skeleton-variants";

export function EditorSkeleton() {
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]" aria-busy="true">
      <SkeletonBlock label="Cargando tu pedido" className="h-96" />
      <SkeletonBlock className="h-40" />
    </div>
  );
}
