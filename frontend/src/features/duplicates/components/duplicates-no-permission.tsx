import { StatusMessage } from "@/features/shell";

// What a user without duplicates.review sees on /orders/duplicates.
export function DuplicatesNoPermission() {
  return (
    <StatusMessage
      title="Sin permiso para esta pantalla"
      message="Tu usuario no puede abrir la revisión. Pide a un administrador que te dé acceso."
    />
  );
}
