import { StatusMessage } from "@/features/shell";

// What a user without orders.capture sees on /orders/new.
export function OrderNewNoPermission() {
  return (
    <StatusMessage
      title="Sin permiso para esta pantalla"
      message="Tu usuario no puede registrar pedidos. Pide a un administrador que te dé acceso."
    />
  );
}
