"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { SkeletonText } from "@/components/skeleton-variants";
import { type Customer, useCustomer, useMunicipalities } from "@/features/customers";
import { CustomerFields } from "@/features/orders/components/customer-fields";
import { LoadErrorNotice } from "@/features/orders/components/load-error-notice";
import { TextField } from "@/features/orders/components/text-field";
import { useDraftActions, useDraftCustomer, useDraftErrors } from "@/features/orders/context/order-draft-context";
import { useSaving } from "@/features/orders/context/order-save-context";
import { customerValues } from "@/features/orders/customer-rules";
import { CUSTOMER_LOAD_ERROR_KEY, fieldId } from "@/features/orders/field-id";
import { useCheckField, useDraftField } from "@/features/orders/hooks/use-draft-field";
import { usePermission } from "@/lib/auth";

function ConnectedFields({ stored, nameField }: { stored: Customer | null; nameField?: ReactNode }) {
  const customer = useDraftCustomer();
  const errors = useDraftErrors();
  const { dispatch } = useDraftActions();
  const check = useCheckField();
  const saving = useSaving();
  const municipalities = useMunicipalities();

  return (
    <CustomerFields
      municipalities={municipalities}
      {...customerValues(customer.fields, stored)}
      idOf={(field) => fieldId(`customer.${field}`)}
      errorOf={(field) => errors[`customer.${field}`]}
      onChange={(field, value) => dispatch({ type: "setCustomerField", field, value })}
      onBlur={(field) => check(`customer.${field}`)}
      disabled={saving}
      nameField={nameField}
    />
  );
}

// "Crear cliente nuevo": the fields of a customer that is created with the order.
export function NewCustomerDetails() {
  const { name } = useDraftCustomer();
  const { dispatch } = useDraftActions();
  const field = useDraftField("requested_by");

  return (
    <ConnectedFields
      stored={null}
      nameField={
        <TextField
          {...field}
          label="Nombre"
          value={name}
          onChange={(next) => dispatch({ type: "renameCustomer", name: next })}
          required
        />
      }
    />
  );
}

// The chosen customer: what is stored, locked, and the gaps to fill in.
export function ExistingCustomerDetails({ id }: { id: number }) {
  return (
    // Always there, so a save that can't load the customer has where to put the focus.
    <div
      id={fieldId(CUSTOMER_LOAD_ERROR_KEY)}
      tabIndex={-1}
      className="flex scroll-mt-24 flex-col gap-4 rounded-lg outline-none focus-visible:outline-3 focus-visible:outline-ring"
    >
      <StoredCustomer id={id} />
    </div>
  );
}

function StoredCustomer({ id }: { id: number }) {
  const { data, error, refetch, isFetching } = useCustomer(id);
  const canManageCustomers = usePermission("customers.manage");

  if (!data && error) {
    return (
      <LoadErrorNotice
        message={`No pudimos cargar los datos del cliente. ${error.message}`}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  }
  if (!data) return <SkeletonText lines={4} label="Cargando los datos del cliente" />;

  return (
    <>
      <ConnectedFields stored={data} />
      <p className="text-sm leading-normal text-muted-foreground">
        {canManageCustomers ? (
          <>
            Para corregir un dato guardado, ve a{" "}
            <Link
              href={`/customers?customer=${id}`}
              className="rounded-sm font-semibold text-foreground underline underline-offset-2 outline-none focus-visible:outline-3 focus-visible:outline-ring"
            >
              Clientes
            </Link>
            .
          </>
        ) : (
          "Para corregir un dato guardado, pídeselo a un administrador."
        )}
      </p>
    </>
  );
}
