import { SkeletonBlock, SkeletonText } from "@/components/skeleton-variants";

export function EditorSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <SkeletonText />
      <SkeletonBlock label="Cargando tu pedido" className="h-40" />
    </div>
  );
}
