import { SentListSkeleton } from "@/features/portal";

export default function SentPedidosLoading() {
  return (
    <div className="mx-auto w-full max-w-[640px] rounded-lg border border-border bg-card lg:max-w-[1080px]">
      <SentListSkeleton />
    </div>
  );
}
