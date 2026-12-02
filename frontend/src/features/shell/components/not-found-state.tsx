import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/features/shell/components/status-message";

// Same copy as Flask's not_found.html.
export function NotFoundState() {
  return (
    <StatusMessage
      title="Página no encontrada"
      message="La página que buscas no existe o ya no está disponible."
      action={
        <Button variant="primary" asChild>
          <Link href="/">Volver al inicio</Link>
        </Button>
      }
    />
  );
}
