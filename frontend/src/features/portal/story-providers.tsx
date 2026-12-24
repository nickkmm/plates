import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { portalKeys } from "@/features/portal/api/portal-keys";
import {
  initialPortalPedidoState,
  type PortalPedidoState,
  PortalPedidoProvider,
} from "@/features/portal/context/portal-pedido-context";
import type { OpenPedido, PedidoLine, PortalPedido, PortalPedidoDetail } from "@/features/portal/schemas";
import { SessionProvider, sessionKeys } from "@/lib/auth";

export function storyLine(changes: Partial<PedidoLine> = {}): PedidoLine {
  return {
    id: 1,
    added_at: "2026-12-19T15:00:00Z",
    line_type: "placa",
    plate_type: "CARRO PARTICULAR",
    plate_number: "ABC123",
    plate_to: null,
    quantity: 1,
    city: "CALI",
    warnings: [],
    photos: { front: null, back: null },
    ...changes,
  };
}

export const STORY_LINES: PedidoLine[] = [
  storyLine(),
  storyLine({ id: 2, plate_type: "MOTO PARTICULAR", plate_number: "KWD91G", city: "PALMIRA" }),
  storyLine({ id: 3, line_type: "rango", plate_type: "REMOLQUE", plate_number: "R12345", plate_to: "R12353", quantity: 9, city: "COLOMBIA" }),
];

export const STORY_RETURNED: PortalPedido = {
  id: 9,
  number: "P-0231",
  payment_method: "EFECTIVO",
  return_note: "Revisa la ciudad de la placa ABC123.",
  returned_at: "2026-12-18T10:00:00Z",
  state: { code: "returned", label: "Devuelto", delivered_at: null, order_number: null, received_by_name: null },
  submitted_at: "2026-12-17T10:00:00Z",
};

export function storyState(code: string, label: string): PortalPedido["state"] {
  return { code, label, delivered_at: null, order_number: null, received_by_name: null };
}

export function storySent(changes: Partial<PortalPedidoDetail> = {}): PortalPedidoDetail {
  return {
    id: 12,
    number: "P-0232",
    payment_method: "TRANSFERENCIA",
    return_note: null,
    returned_at: null,
    state: storyState("pending_review", "Por revisar"),
    submitted_at: "2026-12-20T15:00:00Z",
    lines: STORY_LINES,
    ...changes,
  };
}

export const STORY_DELIVERED = storySent({
  id: 7,
  number: "P-0198",
  state: {
    code: "delivered",
    label: "Entregado",
    delivered_at: "2026-12-15T16:00:00Z",
    order_number: "4123",
    received_by_name: "ANA RUIZ",
  },
});

type StoryProvidersProps = {
  lines?: PedidoLine[];
  returned?: PortalPedido[];
  sent?: PortalPedidoDetail[];
  state?: PortalPedidoState;
  children: ReactNode;
};

export function StoryProviders({ lines = [], returned = [], sent = [], state = initialPortalPedidoState, children }: StoryProvidersProps) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  const pedido: OpenPedido = { id: 3, lines, updated_at: null };
  client.setQueryData(portalKeys.cities(), ["BOGOTÁ", "CALI", "COLOMBIA", "PALMIRA"]);
  client.setQueryData(portalKeys.openPedido(), pedido);
  client.setQueryData(portalKeys.returnedPedidos(), returned);
  client.setQueryData(portalKeys.sentPedidoList(""), sent);
  for (const pedidoSent of sent) client.setQueryData(portalKeys.sentPedido(pedidoSent.id), pedidoSent);
  client.setQueryData(sessionKeys.me(), {
    user: { id: 7, username: "ana.portal" },
    permissions: [],
    must_change_password: false,
    customer: { id: 12, name: "TRANSPORTES DEL VALLE S.A.S." },
  });
  return (
    <QueryClientProvider client={client}>
      <SessionProvider>
        <TooltipProvider>
          <PortalPedidoProvider initialState={state}>{children}</PortalPedidoProvider>
        </TooltipProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}
