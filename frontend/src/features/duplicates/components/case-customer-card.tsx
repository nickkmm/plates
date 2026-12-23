import type { ReactNode } from "react";
import { type CaseCustomer, ordersText } from "@/features/duplicates/cases";
import { formatDate } from "@/lib/format";

const MISSING = "Sin dato";

function facts(customer: CaseCustomer): [label: string, value: string][] {
  const document = [customer.document_type, customer.document_number].filter(Boolean).join(" ");
  const last = customer.last_order_date ? `, el último del ${formatDate(customer.last_order_date)}` : "";
  return [
    ["Tipo", customer.type ?? MISSING],
    ["Documento", document || MISSING],
    ["Teléfono", customer.phone ?? MISSING],
    ["Correo", customer.email ?? MISSING],
    ["Municipio", customer.municipality ?? MISSING],
    ["Empresa", customer.company ?? "Ninguna"],
    ["Pedidos", `${ordersText(customer.order_count)}${last}`],
  ];
}

type CaseCustomerCardProps = { customer: CaseCustomer; actions?: ReactNode; children?: ReactNode };

export function CaseCustomerCard({ customer, actions, children }: CaseCustomerCardProps) {
  return (
    <section aria-label={customer.name} className="flex flex-col gap-4 rounded-lg border bg-card p-4 text-sm">
      <h3 className="text-base font-semibold break-words text-foreground">{customer.name}</h3>
      <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-2">
        {facts(customer).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      {children}
    </section>
  );
}
