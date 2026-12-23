"use client";

import { type ReactNode, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FormBanner } from "@/components/form-banner";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import type { CaseAction } from "@/features/duplicates/api/use-case-action";
import { CaseCorrectionForm } from "@/features/duplicates/components/case-correction-form";
import { CaseCustomerCard } from "@/features/duplicates/components/case-customer-card";
import { CaseOrderCard } from "@/features/duplicates/components/case-order-card";
import {
  CASE_LABELS,
  type CaseCustomer,
  type CaseOrder,
  caseProblem,
  CORRECT_FIELDS,
  CORRECT_LABELS,
  type CorrectionValues,
  deleteOrderDescription,
  isCustomerCase,
  isOrderNumberCase,
  mergeDescription,
  type ReviewCase,
} from "@/features/duplicates/cases";
import type { ApiError } from "@/lib/api/errors";

type Confirmation = { type: "delete-order"; order: CaseOrder } | { type: "merge"; merged: CaseCustomer; kept: CaseCustomer };

type CasePaneProps = {
  reviewCase: ReviewCase;
  cities: readonly string[];
  canManageCustomers: boolean;
  canDeleteOrders: boolean;
  act: (action: CaseAction) => void;
  clearError: () => void;
  saving: boolean;
  error: ApiError | null;
};

function initialValues(reviewCase: ReviewCase, targetId: number): CorrectionValues {
  const customer = reviewCase.customers.find((item) => item.id === targetId);
  if (reviewCase.kind === "shared_document") return { document_number: customer?.document_number ?? "" };
  if (reviewCase.kind === "invalid_phone") return { phone: customer?.phone ?? "" };
  if (reviewCase.kind !== "plate_quantity") return {};
  const plate = reviewCase.orders.flatMap((order) => order.plates).find((item) => item.id === targetId);
  return { quantity: String(plate?.quantity ?? ""), city: plate?.city ?? "" };
}

export function CasePane({ reviewCase, cities, canManageCustomers, canDeleteOrders, act, clearError, saving, error }: CasePaneProps) {
  const [correcting, setCorrecting] = useState<number | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const { kind, plate_id: plateId, orders, customers } = reviewCase;
  const canCorrect = !isCustomerCase(kind) || canManageCustomers;
  const fields = CORRECT_FIELDS[kind];
  const isFieldError = correcting !== null && fields.some((field) => error?.fields?.[field]);
  const isConfirming = confirmation !== null && !error;

  function correctButton(targetId: number): ReactNode {
    if (!canCorrect || correcting === targetId) return null;
    return (
      <Button
        variant={plateId !== null || customers.length === 1 || orders.length === 1 ? "primary" : "ghost"}
        disabled={saving}
        onClick={() => {
          clearError();
          setCorrecting(targetId);
        }}
      >
        {CORRECT_LABELS[kind]}
      </Button>
    );
  }

  function correctForm(targetId: number): ReactNode {
    if (correcting !== targetId) return null;
    return (
      <CaseCorrectionForm
        fields={fields}
        initial={initialValues(reviewCase, targetId)}
        cities={cities}
        onSubmit={(changes) => act({ type: "correct", reviewCase, targetId, changes })}
        onCancel={() => {
          clearError();
          setCorrecting(null);
        }}
        error={error}
        saving={saving}
      />
    );
  }

  function ask(next: Confirmation) {
    clearError();
    setConfirmation(next);
  }

  return (
    <>
      <div className="flex flex-col gap-2">
        <h2>
          <StatusBadge tone="warning" label={CASE_LABELS[kind]} wrap className="text-base font-semibold" />
        </h2>
        <p className="text-sm break-words text-foreground">{caseProblem(reviewCase)}</p>
        {reviewCase.hint && (
          <p className="text-sm break-words text-foreground">
            <span className="font-semibold">Pista:</span> {reviewCase.hint}
          </p>
        )}
      </div>
      <div role="group" aria-label="Acciones del caso" className="flex flex-wrap gap-2">
        <Button variant="ghost" disabled={saving} onClick={() => act({ type: "accept", reviewCase })}>
          Está bien así
        </Button>
        {!reviewCase.is_postponed && (
          <Button variant="ghost" disabled={saving} onClick={() => act({ type: "postpone", reviewCase })}>
            Dejar para después
          </Button>
        )}
      </div>
      {error && !isFieldError && <FormBanner message={error.message} />}
      {!canCorrect && <p className="text-sm text-muted-foreground">Para corregirlo necesitas el permiso Gestionar clientes.</p>}
      {orders.map((order) => {
        const targetId = plateId ?? order.id;
        return (
          <CaseOrderCard
            key={order.id}
            order={order}
            markedPlate={plateId}
            actions={
              <>
                {correctButton(targetId)}
                {isOrderNumberCase(kind) && canDeleteOrders && (
                  <Button variant="ghost" className="text-danger" disabled={saving} onClick={() => ask({ type: "delete-order", order })}>
                    Eliminar pedido
                  </Button>
                )}
              </>
            }
          >
            {correctForm(targetId)}
          </CaseOrderCard>
        );
      })}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-2">
        {customers.map((customer) => (
          <CaseCustomerCard
            key={customer.id}
            customer={customer}
            actions={
              canManageCustomers && (
                <>
                  {correctButton(customer.id)}
                  {customers
                    .filter((other) => other.id !== customer.id)
                    .map((kept) => (
                      <Button key={kept.id} variant="ghost" className="max-w-full" disabled={saving} onClick={() => ask({ type: "merge", merged: customer, kept })}>
                        <span className="truncate">Unir a {kept.name}</span>
                      </Button>
                    ))}
                </>
              )
            }
          >
            {correctForm(customer.id)}
          </CaseCustomerCard>
        ))}
      </div>
      {confirmation && (
        <ConfirmDialog
          open={isConfirming}
          onOpenChange={(open) => !open && !saving && setConfirmation(null)}
          title={confirmation.type === "merge" ? `¿Unir ${confirmation.merged.name} a ${confirmation.kept.name}?` : `¿Eliminar el pedido ${confirmation.order.order_number}?`}
          description={confirmation.type === "merge" ? mergeDescription(confirmation.merged, confirmation.kept) : deleteOrderDescription(confirmation.order)}
          confirmLabel={confirmation.type === "merge" ? "Unir clientes" : "Eliminar pedido"}
          onConfirm={() => act({ ...confirmation, reviewCase })}
          loading={saving}
        />
      )}
    </>
  );
}
