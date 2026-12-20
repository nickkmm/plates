"use client";

import { useReturnedPedidos } from "@/features/portal/api/use-returned-pedidos";
import { ReturnedBannerList } from "@/features/portal/components/returned-banner-list";

export function ReturnedBanners() {
  const returned = useReturnedPedidos();
  return <ReturnedBannerList pedidos={returned.data ?? []} />;
}
