import { StatusSign, type StatusTone } from "@/components/status-sign";
import { type PortalPedido, RETURNED } from "@/features/portal/schemas";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const STEPS = [
  { code: "pending_review", label: "Por revisar" },
  { code: "received", label: "Recibido" },
  { code: "in_production", label: "En producción" },
  { code: "ready", label: "Listo" },
  { code: "delivered", label: "Entregado" },
] as const;

type StepCode = (typeof STEPS)[number]["code"];
type Progress = Pick<PortalPedido, "state" | "submitted_at" | "returned_at">;

function stepDetails(code: StepCode, { state, submitted_at, returned_at }: Progress): string[] {
  if (code === "pending_review") {
    const returned = state.code === RETURNED && returned_at;
    return returned ? [`Devuelto el ${formatDate(returned_at)}`] : [`Enviado el ${formatDate(submitted_at)}`];
  }
  if (code !== "delivered" || state.code !== "delivered") return [];
  return [
    ...(state.received_by_name ? [`Recibió ${state.received_by_name}`] : []),
    ...(state.delivered_at ? [formatDate(state.delivered_at)] : []),
  ];
}

function signTone(index: number, current: number, stateCode: string): StatusTone {
  if (index > current) return "neutral";
  if (index < current || stateCode === "delivered") return "success";
  return stateCode === RETURNED ? "warning" : "info";
}

export function PedidoProgress({ pedido }: { pedido: Progress }) {
  const returned = pedido.state.code === RETURNED;
  const current = returned ? 0 : STEPS.findIndex((step) => step.code === pedido.state.code);

  return (
    <ol aria-label="Avance del pedido" className="flex flex-col">
      {STEPS.map((step, index) => (
        <li key={step.code} aria-current={index === current ? "step" : undefined} className="group flex gap-3">
          <span aria-hidden="true" className="flex flex-col items-center pt-0.5">
            <StatusSign tone={signTone(index, current, pedido.state.code)} />
            <span className="my-1 w-px flex-1 bg-border group-last:hidden" />
          </span>
          <div className="pb-4 text-sm leading-normal group-last:pb-0">
            <p className={cn(index === current && "font-semibold", index > current && "text-muted-foreground")}>
              {returned && index === 0 ? "Devuelto para corregir" : step.label}
              {index < current && <span className="sr-only"> (completado)</span>}
              {index > current && <span className="sr-only"> (pendiente)</span>}
            </p>
            {stepDetails(step.code, pedido).map((detail) => (
              <p key={detail} className="break-words text-muted-foreground">
                {detail}
              </p>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}
