"use client";

import { PageHeader } from "@/components/page-header";
import { useAssignsOrderNumber } from "@/features/orders/api/use-order-settings";
import { CustomerSection } from "@/features/orders/components/customer-section";
import { LoadOrderSection } from "@/features/orders/components/load-order-section";
import { OrderFormBanner } from "@/features/orders/components/order-form-banner";
import { OrderHeaderSection } from "@/features/orders/components/order-header-section";
import { OrderSummaryPanel } from "@/features/orders/components/order-summary-panel";
import { PlateLinesSection } from "@/features/orders/components/plate-lines-section";
import { ReplaceOrderDialog } from "@/features/orders/components/replace-order-dialog";
import { SaveBar } from "@/features/orders/components/save-bar";
import { SaveConflictDialog } from "@/features/orders/components/save-conflict-dialog";
import { usePrefillActions, usePrefillState } from "@/features/orders/context/order-prefill-context";
import { useDraftCustomer, useDraftSource } from "@/features/orders/context/order-draft-context";
import { useSaveActions, useSaveState } from "@/features/orders/context/order-save-context";
import { BANNER_KEY, fieldId } from "@/features/orders/field-id";
import { useOrderShortcuts } from "@/features/orders/hooks/use-order-shortcuts";
import { usePermission } from "@/lib/auth";

// Form pattern, page variant: the form on the left, the sticky summary on the
// right. Enter in a field never saves by accident; the button and Ctrl+Enter do.
export function OrderForm() {
  const { banner, conflict, saving } = useSaveState();
  const { cancel, confirmConflict, askToReplace, selectCompany, selectExistingCustomer } = useSaveActions();
  const customer = useDraftCustomer();
  const { reading } = usePrefillState();
  const { retryLink } = usePrefillActions();
  const canViewOrders = usePermission("records.view");
  const canReviewDeclarations = usePermission("declarations.review");
  const canReviewCustomerPedidos = usePermission("customer_pedidos.review");
  const assignsNumber = useAssignsOrderNumber();
  const isCustomerPedido = useDraftSource().kind === "customer_pedido";
  const canReplace = !assignsNumber && !isCustomerPedido;
  useOrderShortcuts();

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <PageHeader title="Nuevo pedido" description="Los campos con * son obligatorios." />
      {banner && (
        <div
          id={fieldId(BANNER_KEY)}
          tabIndex={-1}
          className="scroll-mt-20 rounded-lg outline-none focus-visible:outline-3 focus-visible:outline-ring"
        >
          <OrderFormBanner
            banner={banner}
            onRetry={retryLink}
            retrying={reading === "link"}
            canViewOrders={canViewOrders}
            canReviewDeclarations={canReviewDeclarations}
            canReviewCustomerPedidos={canReviewCustomerPedidos}
          />
        </div>
      )}
      <form
        noValidate
        aria-label="Nuevo pedido"
        aria-busy={saving || reading !== null}
        onSubmit={(event) => event.preventDefault()}
        // The top bar and the bottom bar never cover the focused field.
        className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_20rem] [&_:is(input,button)]:scroll-mt-24 [&_:is(input,button)]:scroll-mb-28"
      >
        <div className="flex min-w-0 flex-col gap-6">
          <LoadOrderSection />
          <OrderHeaderSection />
          <CustomerSection />
          <PlateLinesSection />
        </div>
        <OrderSummaryPanel />
      </form>
      <SaveBar />
      <SaveConflictDialog
        conflict={conflict}
        saving={saving}
        linked={canViewOrders}
        onCancel={cancel}
        onConfirm={confirmConflict}
        onReplace={canReplace ? askToReplace : null}
        customerName={customer.name}
        onSelectCustomer={selectExistingCustomer}
        onSelectCompany={selectCompany}
      />
      <ReplaceOrderDialog />
    </div>
  );
}
