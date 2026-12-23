"use client";

import { useId, useRef } from "react";
import { EmptyState } from "@/components/empty-state";
import { SidePanel } from "@/components/side-panel";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { toastSuccess } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useCustomer } from "@/features/customers/api/use-customer";
import { useCustomerOwnershipCards } from "@/features/customers/api/use-customer-ownership-cards";
import { useMunicipalities } from "@/features/customers/api/use-municipalities";
import { useUpdateCustomer } from "@/features/customers/api/use-update-customer";
import { CustomerForm, type CustomerFormHandle } from "@/features/customers/components/customer-form";
import { CustomerFormFooter } from "@/features/customers/components/customer-form-footer";
import { CustomerMembers } from "@/features/customers/components/customer-members";
import { OwnershipCards } from "@/features/customers/components/ownership-cards";
import { PortalAccess } from "@/features/customers/components/portal-access";
import type { CustomerChanges } from "@/features/customers/schemas";
import { ApiError } from "@/lib/api/errors";
import { Can } from "@/lib/auth";

type CustomerPanelProps = { customerId: number; open: boolean; onClose: () => void };

// The side panel of one customer: the edit form, their ownership cards and
// Acceso al portal. It stays open after a save; the cards and the portal
// users load on their own and never block the form.
export function CustomerPanel({ customerId, open, onClose }: CustomerPanelProps) {
  const formId = useId();
  const form = useRef<CustomerFormHandle>(null);
  const customer = useCustomer(customerId);
  const cards = useCustomerOwnershipCards(customerId);
  const update = useUpdateCustomer();
  const municipalities = useMunicipalities();

  const data = customer.data;
  const notFound = customer.error instanceof ApiError && customer.error.status === 404;
  // Who this is at a glance, under the name: "CLIENTE, CÉDULA, N° 1032456789"
  // (a type with no number still shows: "CLIENTE, CÉDULA").
  const summary = data
    ? [data.type, data.document_type, data.document_number && `N° ${data.document_number}`].filter(Boolean).join(", ")
    : "";
  const showCards = data?.type === "CLIENTE" || (cards.data?.length ?? 0) > 0 || cards.isError;

  function save(changes: CustomerChanges) {
    // Nothing changed: what is on screen is already what is stored.
    if (Object.keys(changes).length === 0) {
      toastSuccess("Cliente guardado");
      return;
    }
    update.mutate({ id: customerId, changes }, { onSuccess: () => toastSuccess("Cliente guardado") });
  }

  let body;
  if (data) {
    body = (
      <div className="flex flex-col gap-8">
        <CustomerForm
          ref={form}
          customer={data}
          formId={formId}
          onSubmit={save}
          error={update.error}
          pending={update.isPending}
          municipalities={municipalities}
        />
        {data.members.length > 0 && <CustomerMembers members={data.members} />}
        {showCards && (
          <OwnershipCards
            cards={cards.data ?? []}
            loading={cards.isPending}
            error={cards.error?.message ?? null}
            onRetry={() => void cards.refetch()}
          />
        )}
        <Can permission="customers.manage">
          <PortalAccess customer={data} onEditField={(field) => form.current?.focusField(field)} />
        </Can>
      </div>
    );
  } else if (notFound) {
    body = (
      <EmptyState
        message="No encontramos este cliente"
        action={
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        }
      />
    );
  } else if (customer.error) {
    body = (
      <EmptyState
        message={customer.error.message}
        action={
          <Button variant="ghost" onClick={() => void customer.refetch()}>
            Reintentar
          </Button>
        }
      />
    );
  } else {
    body = <SkeletonBlock label="Cargando cliente" />;
  }

  return (
    <SidePanel
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={data?.name ?? "Cliente"}
      description={summary || undefined}
      footer={data && <CustomerFormFooter formId={formId} pending={update.isPending} onCancel={onClose} />}
    >
      {body}
    </SidePanel>
  );
}
