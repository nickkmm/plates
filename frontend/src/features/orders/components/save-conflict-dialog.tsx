import { useEffect, useRef, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { CustomerRef } from "@/features/customers";
import { OrderLink } from "@/features/orders/components/existing-orders-warning";
import { memberName } from "@/features/orders/customer-rules";
import type { SaveConflict } from "@/features/orders/save-conflict";
import type { DuplicatePlate, ExistingOrder, SameDocumentCustomer } from "@/features/orders/schemas";
import { formatDate } from "@/lib/format";

type SaveConflictDialogProps = {
  conflict: SaveConflict | null;
  saving: boolean;
  /** Whether the user may open an order. */
  linked: boolean;
  onCancel: () => void;
  onConfirm: (kind: SaveConflict["kind"]) => void;
  onReplace: (() => void) | null;
  customerName: string;
  onSelectCustomer: (customer: SameDocumentCustomer) => void;
  onSelectCompany: (company: CustomerRef) => void;
};

type CompanyItemProps = { company: CustomerRef; customerName: string; saving: boolean; onSelect: (company: CustomerRef) => void };

function CompanyItem({ company, customerName, saving, onSelect }: CompanyItemProps) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
      <span className="min-w-0 break-words">
        Crear <span className="font-semibold">{memberName(customerName, company.name)}</span>
      </span>
      <Button variant="ghost" disabled={saving} onClick={() => onSelect(company)}>
        Pertenece a {company.name}
      </Button>
    </li>
  );
}

function companiesOf(customers: readonly SameDocumentCustomer[]): CustomerRef[] {
  const companies = customers.flatMap(({ company }) => company ?? []);
  return [...new Map(companies.map((company) => [company.id, company])).values()];
}

type CustomerItemProps = { customer: SameDocumentCustomer; saving: boolean; onSelect: (customer: SameDocumentCustomer) => void };

function CustomerItem({ customer, saving, onSelect }: CustomerItemProps) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2">
      <span className="min-w-0 font-semibold break-words">{customer.name}</span>
      <Button variant="ghost" disabled={saving} aria-label={`Usar ${customer.name}`} onClick={() => onSelect(customer)}>
        Usar este cliente
      </Button>
    </li>
  );
}

function OrderItem({ order, linked }: { order: ExistingOrder; linked: boolean }) {
  return (
    <li className="break-words">
      Pedido <OrderLink order={order} linked={linked} /> de {order.customer}, {formatDate(order.order_date)}
    </li>
  );
}

function PlateItem({ plate, linked }: { plate: DuplicatePlate; linked: boolean }) {
  return (
    <li>
      <span className="font-mono font-bold">{plate.plate_number}</span>
      {plate.orders.length === 0 ? (
        <span className="block">Se repite en este pedido</span>
      ) : (
        <ul>
          {plate.orders.map((order) => (
            <OrderItem key={order.id} order={order} linked={linked} />
          ))}
        </ul>
      )}
    </li>
  );
}

function copyOf(conflict: SaveConflict, replaceable: boolean): { title: string; description: string } {
  if (conflict.kind === "customer") {
    return {
      title: "Este documento ya es de otro cliente",
      description: "Usa el cliente que ya existe, o crea otro con el mismo documento.",
    };
  }
  if (conflict.kind === "order_number") {
    const [{ order_number }] = conflict.orders;
    return {
      title: `Ya existe el pedido ${order_number}`,
      description: replaceable
        ? "Guárdalo como otro pedido con el mismo número, o reemplaza el que ya existe."
        : "Cambia el número, o guárdalo como otro pedido con el mismo número.",
    };
  }
  return conflict.plates.length === 1
    ? { title: "Esta placa ya existe", description: "Corrígela, o guarda el pedido con la placa repetida." }
    : { title: "Estas placas ya existen", description: "Corrígelas, o guarda el pedido con las placas repetidas." };
}

// A save the API refused until someone confirms. The same dialog stays open
// when one confirmation leads to the next.
export function SaveConflictDialog({
  conflict, saving, linked, customerName, onCancel, onConfirm, onReplace, onSelectCustomer, onSelectCompany,
}: SaveConflictDialogProps) {
  const cancel = useRef<HTMLButtonElement>(null);
  const kind = conflict?.kind;
  useEffect(() => {
    cancel.current?.focus();
  }, [kind]);

  let list: ReactNode = null;
  if (conflict?.kind === "customer") {
    list = (
      <>
        {conflict.customers.map((customer) => (
          <CustomerItem key={customer.id} customer={customer} saving={saving} onSelect={onSelectCustomer} />
        ))}
        {companiesOf(conflict.customers).map((company) => (
          <CompanyItem
            key={`company-${company.id}`}
            company={company}
            customerName={customerName}
            saving={saving}
            onSelect={onSelectCompany}
          />
        ))}
      </>
    );
  } else if (conflict?.kind === "order_number") {
    list = conflict.orders.map((order) => <OrderItem key={order.id} order={order} linked={linked} />);
  } else if (conflict) {
    list = conflict.plates.map((plate) => <PlateItem key={plate.plate_number} plate={plate} linked={linked} />);
  }

  return (
    <AlertDialog open={conflict !== null} onOpenChange={(open) => !open && onCancel()}>
      {conflict && (
        // Whoever closes the dialog moves the focus: back to the form, or to the field to correct.
        <AlertDialogContent className="data-[size=default]:sm:max-w-md" onCloseAutoFocus={(event) => event.preventDefault()}>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-semibold">{copyOf(conflict, onReplace !== null).title}</AlertDialogTitle>
            <AlertDialogDescription>{copyOf(conflict, onReplace !== null).description}</AlertDialogDescription>
          </AlertDialogHeader>
          <ul tabIndex={0} aria-label="Ya registrado" className="flex max-h-60 flex-col gap-2 overflow-y-auto text-sm outline-none focus-visible:outline-3 focus-visible:outline-ring">
            {list}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel ref={cancel}>Cancelar</AlertDialogCancel>
            {conflict.kind === "order_number" && onReplace && (
              <Button variant="ghost" disabled={saving} onClick={onReplace}>
                Reemplazar
              </Button>
            )}
            <Button loading={saving} onClick={() => onConfirm(conflict.kind)}>
              {conflict.kind === "customer" ? "Crear cliente nuevo" : "Guardar de todas formas"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
}
