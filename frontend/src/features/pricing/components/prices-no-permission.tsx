import { StatusMessage } from "@/features/shell";

// What a user without pricing.manage sees on /prices.
export function PricesNoPermission() {
  return (
    <StatusMessage
      title="Sin permiso para esta pantalla"
      message="Tu usuario no puede editar los precios. Pide a un administrador que te dé acceso."
    />
  );
}
