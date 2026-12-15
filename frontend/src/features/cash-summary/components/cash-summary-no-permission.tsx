import { StatusMessage } from "@/features/shell";

// A user without cash_summary.view, or one the API refuses with a 403.
export function CashSummaryNoPermission() {
  return (
    <StatusMessage
      title="Sin permiso para esta pantalla"
      message="Tu usuario no puede ver el cuadre de caja. Pide a un administrador que te dé acceso."
    />
  );
}
