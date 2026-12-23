"use client";

import { cn } from "cn";
import { ArrowLeftIcon } from "lucide-react";
import { useQueryStates } from "nuqs";
import { useRef } from "react";
import { flushSync } from "react-dom";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { useCustomerPedidos } from "@/features/customer-pedidos/api/use-customer-pedidos";
import { PedidoList } from "@/features/customer-pedidos/components/pedido-list";
import { PedidoPane } from "@/features/customer-pedidos/components/pedido-pane";
import { PedidoTabs } from "@/features/customer-pedidos/components/pedido-tabs";
import { CUSTOMER_PEDIDOS_URL_STATE, customerPedidosUrl } from "@/features/customer-pedidos/url-state";

export function CustomerPedidosView() {
  const [{ tab, pedido: openId }, setParams] = useQueryStates(CUSTOMER_PEDIDOS_URL_STATE);
  const list = useCustomerPedidos(tab);
  const listRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const isOpen = openId !== null;

  const select = (id: number | null) => void setParams({ pedido: id });

  function choose(id: number) {
    flushSync(() => select(id));
    const list = listRef.current;
    if (list && getComputedStyle(list).display === "none") paneRef.current?.focus({ preventScroll: true });
  }

  function open(id: number) {
    flushSync(() => select(id));
    paneRef.current?.focus({ preventScroll: true });
  }

  function close() {
    const row = `[data-pedido-id="${openId}"]`;
    flushSync(() => select(null));
    const target = listRef.current?.querySelector<HTMLElement>(row) ?? listRef.current;
    target?.focus();
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Pedidos de clientes" description="Revisa lo que envían los clientes desde el portal y crea el pedido." />
      <PedidoTabs
        tab={tab}
        counts={list.data?.counts}
        hrefFor={(next) => customerPedidosUrl("/customer-pedidos", { tab: next })}
        onSelect={(next) => void setParams({ tab: next, pedido: null })}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)]">
        <div
          ref={listRef}
          tabIndex={-1}
          className={cn(
            "min-w-0 outline-none lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto",
            isOpen && "hidden lg:block",
          )}
        >
          <PedidoList
            tab={tab}
            items={list.isPlaceholderData ? undefined : list.data?.items}
            selectedId={openId}
            error={list.error?.message ?? null}
            onRetry={() => void list.refetch()}
            onSelect={choose}
            onOpen={open}
          />
        </div>
        <div
          ref={paneRef}
          tabIndex={-1}
          role="region"
          aria-label="Pedido abierto"
          className={cn("flex min-w-0 flex-col gap-4 outline-none", !isOpen && "hidden lg:flex")}
        >
          {isOpen ? (
            <>
              <Button variant="ghost" className="self-start lg:hidden" onClick={close}>
                <ArrowLeftIcon aria-hidden="true" />
                Volver a la lista
              </Button>
              <PedidoPane key={openId} id={openId} onClose={close} />
            </>
          ) : (
            <EmptyState message="Elige un pedido de la lista" />
          )}
        </div>
      </div>
    </div>
  );
}
