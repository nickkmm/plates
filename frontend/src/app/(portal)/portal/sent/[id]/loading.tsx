import { SentPedidoSkeleton } from "@/features/portal";

export default function SentPedidoLoading() {
  return (
    <div className="mx-auto w-full max-w-[640px] lg:max-w-[1080px]">
      <SentPedidoSkeleton />
    </div>
  );
}
