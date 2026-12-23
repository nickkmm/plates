import type { ReactNode } from "react";
import { TextLink } from "@/features/customer-pedidos/components/text-link";
import {
  type AuditEvent,
  type CustomerPedido,
  customerDocument,
  UNKNOWN_CUSTOMER,
} from "@/features/customer-pedidos/schemas";
import { formatDateTime } from "@/lib/format";

type PedidoFactsProps = { pedido: CustomerPedido; canOpenCustomers: boolean };

function eventText({ at, by }: AuditEvent): string {
  return by ? `${formatDateTime(at)}, por ${by}` : formatDateTime(at);
}

export function PedidoFacts({ pedido, canOpenCustomers }: PedidoFactsProps) {
  const { customer, audit } = pedido;
  const facts: [label: string, value: ReactNode][] = [
    [
      "Cliente",
      customer ? (
        <TextLink href={`/customers?customer=${customer.id}`} linked={canOpenCustomers}>
          {customer.name}
        </TextLink>
      ) : (
        UNKNOWN_CUSTOMER
      ),
    ],
    ["Documento", customerDocument(customer) || "Sin documento"],
    ["Método de pago", pedido.payment_method ?? "Sin método de pago"],
    ["Enviado", eventText(audit.submitted)],
    ...(audit.returned ? [["Devuelto", eventText(audit.returned)] as [string, ReactNode]] : []),
    ...(audit.attended ? [["Atendido", eventText(audit.attended)] as [string, ReactNode]] : []),
  ];
  return (
    <section aria-label="Datos del pedido" className="rounded-lg border bg-card p-4">
      <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-[max-content_1fr] sm:gap-y-2">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="pt-1 text-muted-foreground sm:pt-0">{label}</dt>
            <dd className="min-w-0 break-words text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
