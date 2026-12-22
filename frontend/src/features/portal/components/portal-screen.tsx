"use client";

import { PedidoEditor } from "@/features/portal/components/pedido-editor";
import { ReturnedBanners } from "@/features/portal/components/returned-banners";
import { PortalPedidoProvider } from "@/features/portal/context/portal-pedido-context";
import { useSession } from "@/lib/auth";

export function PortalScreen() {
  const session = useSession();
  const customerName = session.status === "authenticated" ? session.customer?.name : undefined;

  return (
    <PortalPedidoProvider>
      <div className="mx-auto flex w-full max-w-[640px] lg:max-w-[1080px] flex-col gap-6">
        <header className="flex flex-col gap-1">
          <h1 className="text-2xl leading-tight font-semibold">Mi pedido</h1>
          {customerName && <p className="text-sm text-muted-foreground">{customerName}</p>}
        </header>
        <ReturnedBanners />
        <PedidoEditor />
      </div>
    </PortalPedidoProvider>
  );
}
