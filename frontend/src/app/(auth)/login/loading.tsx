import { SkeletonBlock } from "@/components/skeleton-variants";

export default function Loading() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <SkeletonBlock className="w-full max-w-sm" />
    </main>
  );
}
