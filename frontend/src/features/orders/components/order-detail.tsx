import { OrderCustomerSection } from "@/features/orders/components/order-customer-section";
import { OrderDeclarationsSection } from "@/features/orders/components/order-declarations-section";
import { OrderDeliverySection } from "@/features/orders/components/order-delivery-section";
import { OrderHeaderSection } from "@/features/orders/components/order-header-section";
import { OrderPlatesSection } from "@/features/orders/components/order-plates-section";
import { OrderTimeline } from "@/features/orders/components/order-timeline";
import type { Order } from "@/features/orders/schemas";

type OrderDetailProps = {
  order: Order;
  canViewProduction: boolean;
  canReviewDeclarations: boolean;
};

// The read-only order, section by section. Nothing here edits.
export function OrderDetail({ order, canViewProduction, canReviewDeclarations }: OrderDetailProps) {
  return (
    <div className="flex flex-col gap-8">
      <OrderHeaderSection order={order} />
      <OrderCustomerSection customer={order.customer} />
      <OrderPlatesSection order={order} />
      <OrderTimeline orderId={order.id} events={order.events} canViewProduction={canViewProduction} />
      {order.delivery && <OrderDeliverySection orderId={order.id} delivery={order.delivery} />}
      <OrderDeclarationsSection declarations={order.declarations} canReview={canReviewDeclarations} />
    </div>
  );
}
