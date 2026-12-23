import { Button } from "@/components/ui/button";
import { OrderLink } from "@/features/orders/components/existing-orders-warning";
import type { LinkKind } from "@/features/orders/draft-links";
import type { LoadedSource, OrderBanner } from "@/features/orders/order-banner";
import type { AttendedOrder } from "@/features/orders/schemas";
import { cn } from "@/lib/utils";

const LINK =
  "rounded-sm font-semibold underline underline-offset-2 outline-none focus-visible:outline-3 focus-visible:outline-ring";

type Links = {
  /** declarations.review: the declaration's number opens it. */
  canReviewDeclarations: boolean;
  canReviewCustomerPedidos: boolean;
  /** records.view: the attending order's number opens it. */
  canViewOrders: boolean;
};

type OrderFormBannerProps = Links & {
  banner: OrderBanner;
  onRetry: () => void;
  retrying?: boolean;
};

const UNLINKED_TEXT: Record<LinkKind, string> = {
  declaration: " Si guardas de nuevo, el pedido queda sin declaración.",
  customer_pedido: " Si guardas de nuevo, el pedido queda sin enlazar con el del cliente.",
};

function SourceLink({ href, name, linked }: { href: string; name: string; linked: boolean }) {
  if (!linked) return name;
  return (
    <a href={href} target="_blank" rel="noopener" className={LINK}>
      {name}
      <span className="sr-only"> (se abre en otra pestaña)</span>
    </a>
  );
}

// The API's message with the attending order's number linked where it names it.
function RefusalMessage({ message, order, linked }: { message: string; order: AttendedOrder | null; linked: boolean }) {
  const named = order ? `pedido ${order.order_number}` : null;
  const at = named ? message.indexOf(named) : -1;
  if (!order || at < 0) return message;
  const end = at + named!.length;
  return (
    <>
      {message.slice(0, at)}pedido <OrderLink order={order} linked={linked} />
      {message.slice(end)}
    </>
  );
}

function LoadedFrom({ source, canReviewDeclarations, canReviewCustomerPedidos }: Omit<Links, "canViewOrders"> & { source: LoadedSource }) {
  switch (source.kind) {
    case "file":
      return "Datos cargados del archivo.";
    case "declaration":
      return (
        <>
          Datos cargados de la declaración{" "}
          <SourceLink href={`/declarations?declaration=${source.id}`} name={`#${source.id}`} linked={canReviewDeclarations} />.
        </>
      );
    case "customer_pedido":
      return (
        <>
          Datos cargados del pedido de cliente{" "}
          <SourceLink href={`/customer-pedidos?pedido=${source.id}`} name={source.number} linked={canReviewCustomerPedidos} />.
        </>
      );
  }
}

function Content({ banner, canViewOrders, ...sources }: Links & { banner: OrderBanner }) {
  switch (banner.kind) {
    case "error":
      return <p>{banner.message}</p>;
    case "loaded":
      return (
        <>
          <p>
            <LoadedFrom source={banner.source} {...sources} /> Revísalos antes de guardar.
          </p>
          {banner.notices.length > 0 && (
            <ul className="list-disc pl-5">
              {banner.notices.map((notice) => (
                <li key={notice}>{notice}</li>
              ))}
            </ul>
          )}
        </>
      );
    case "source_refused":
      return (
        <p>
          <RefusalMessage message={banner.message} order={banner.attendedOrder} linked={canViewOrders} />
          {banner.unlinked && UNLINKED_TEXT[banner.source]}
        </p>
      );
  }
}

// The one message at the top of the order form: a refusal no field owns, in
// red, or where the data was loaded from, in blue, with the notices no field
// shows. The form moves the focus to it.
export function OrderFormBanner({ banner, onRetry, retrying = false, ...links }: OrderFormBannerProps) {
  const loaded = banner.kind === "loaded";
  return (
    <div
      role={loaded ? "status" : "alert"}
      className={cn(
        "flex flex-col gap-2 rounded-lg border px-3 py-2.5 text-sm leading-normal",
        loaded ? "border-info bg-info-tint text-foreground" : "border-danger bg-danger-tint text-danger",
      )}
    >
      <Content banner={banner} {...links} />
      {banner.kind === "error" && banner.retry && (
        <Button variant="ghost" size="sm" className="self-start" loading={retrying} onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  );
}
