import { CheckIcon } from "lucide-react";
import type { SaveStatus as Status } from "@/features/portal/context/portal-pedido-context";

const LABELS: Record<Status, string> = { idle: "", saving: "Guardando…", saved: "Guardado" };

export function SaveStatus({ status }: { status: Status }) {
  return (
    <p aria-live="polite" className="flex min-h-5 items-center gap-1 text-sm text-muted-foreground">
      {status === "saved" && <CheckIcon aria-hidden="true" className="size-4 text-success" />}
      {LABELS[status]}
    </p>
  );
}
