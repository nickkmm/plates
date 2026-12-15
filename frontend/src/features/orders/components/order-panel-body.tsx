import { EmptyState } from "@/components/empty-state";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { Button } from "@/components/ui/button";
import { OrderDetail } from "@/features/orders/components/order-detail";
import type { Order } from "@/features/orders/schemas";

type OrderPanelBodyProps = {
  order: Order | undefined;
  notFound: boolean;
  /** The load error's message, with a retry. */
  error: string | null;
  onRetry: () => void;
  onClose: () => void;
  canViewProduction: boolean;
  canReviewDeclarations: boolean;
};

// What the order panel shows: the order, or its not-found, error or loading state.
export function OrderPanelBody({ order, notFound, error, onRetry, onClose, ...permissions }: OrderPanelBodyProps) {
  if (order) return <OrderDetail order={order} {...permissions} />;
  if (notFound) {
    return (
      <EmptyState
        message="No encontramos este pedido"
        action={
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        }
      />
    );
  }
  if (error) {
    return (
      <EmptyState
        message={error}
        action={
          <Button variant="ghost" onClick={onRetry}>
            Reintentar
          </Button>
        }
      />
    );
  }
  return <SkeletonBlock label="Cargando pedido" />;
}
