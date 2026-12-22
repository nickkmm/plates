import { FieldList } from "@/features/orders/components/field-list";
import { PanelSection } from "@/features/orders/components/panel-section";
import { billingText, customerDocumentText, type OrderCustomer } from "@/features/orders/schemas";

// Who the order is for: only the fields the customer has.
export function OrderCustomerSection({ customer }: { customer: OrderCustomer | null }) {
  return (
    <PanelSection title="Cliente">
      {customer ? (
        <FieldList
          fields={[
            { label: "Nombre", value: customer.name },
            { label: "Empresa", value: customer.company?.name },
            { label: "Se factura a", value: customer.company && billingText(customer.billing) },
            { label: "Tipo", value: customer.type },
            { label: "Documento", value: customerDocumentText(customer) },
            { label: "Teléfono", value: customer.phone },
            { label: "Correo", value: customer.email },
            { label: "Dirección", value: customer.address },
            { label: "Barrio", value: customer.neighborhood },
            { label: "Municipio", value: customer.municipality },
          ]}
        />
      ) : (
        <p className="text-sm text-muted-foreground">Este pedido no tiene un cliente asociado.</p>
      )}
    </PanelSection>
  );
}
