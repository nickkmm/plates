"use client";

import { useRef, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { Button } from "@/components/ui/button";
import { useCustomerPedido } from "@/features/customer-pedidos/api/use-customer-pedido";
import { useReturnPedido } from "@/features/customer-pedidos/api/use-return-pedido";
import { PedidoActions } from "@/features/customer-pedidos/components/pedido-actions";
import { PedidoDetail } from "@/features/customer-pedidos/components/pedido-detail";
import { ReturnDialog } from "@/features/customer-pedidos/components/return-dialog";
import { ApiError } from "@/lib/api/errors";
import { usePermission } from "@/lib/auth";

type PedidoPaneProps = { id: number; onClose: () => void };

export function PedidoPane({ id, onClose }: PedidoPaneProps) {
  const detail = useCustomerPedido(id);
  const returning = useReturnPedido(id);
  const canCapture = usePermission("orders.capture");
  const canOpenOrders = usePermission("records.view");
  const canOpenCustomers = usePermission("customers.manage");
  const [dialogOpen, setDialogOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pedido = detail.data;
  const conflict = returning.error?.status === 409 ? returning.error.message : null;

  function changeOpen(open: boolean) {
    if (open) returning.reset();
    setDialogOpen(open);
  }

  function sendBack(note: string) {
    returning.mutate(note, {
      onSuccess: () => setDialogOpen(false),
      onError: (error) => {
        if (error.status === 409) setDialogOpen(false);
      },
    });
  }

  if (!pedido) {
    if (detail.error instanceof ApiError && detail.error.status === 404) {
      return (
        <EmptyState
          message="No encontramos este pedido de cliente"
          action={
            <Button variant="ghost" onClick={onClose}>
              Cerrar
            </Button>
          }
        />
      );
    }
    if (detail.error) {
      return (
        <EmptyState
          message={detail.error.message}
          action={
            <Button variant="ghost" onClick={() => void detail.refetch()}>
              Reintentar
            </Button>
          }
        />
      );
    }
    return <SkeletonBlock label="Cargando el pedido" />;
  }

  return (
    <PedidoDetail
      pedido={pedido}
      headingRef={headingRef}
      banner={conflict}
      canOpenOrders={canOpenOrders}
      canOpenCustomers={canOpenCustomers}
      actions={
        pedido.state === "to_attend" && (
          <PedidoActions pedidoId={id} canCapture={canCapture}>
            <ReturnDialog
              pedidoNumber={pedido.number}
              open={dialogOpen}
              onOpenChange={changeOpen}
              onSubmit={sendBack}
              onEdit={returning.reset}
              saving={returning.isPending}
              error={returning.error}
              focusAfterReturn={() => headingRef.current?.focus()}
            />
          </PedidoActions>
        )
      }
    />
  );
}
