"use client";

import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { useOrderSettings } from "@/features/orders/api/use-order-settings";
import { LoadErrorNotice } from "@/features/orders/components/load-error-notice";
import { OrderNewSkeleton } from "@/features/orders/components/order-new-skeleton";

export function OrderSettingsGate({ children }: { children: ReactNode }) {
  const { data, isError, isFetching, refetch } = useOrderSettings();
  if (data) return children;
  if (!isError) return <OrderNewSkeleton />;
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <PageHeader title="Nuevo pedido" />
      <LoadErrorNotice
        message="No pudimos abrir el nuevo pedido. Revisa tu conexión e inténtalo de nuevo."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    </div>
  );
}
