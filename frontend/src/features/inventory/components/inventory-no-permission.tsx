import { StatusMessage } from "@/features/shell";

// What a user without inventory.manage sees on /inventory.
export function InventoryNoPermission() {
  return (
    <StatusMessage
      title="Sin permiso para esta pantalla"
      message="Tu usuario no puede ver el inventario. Pide a un administrador que te dé acceso."
    />
  );
}
