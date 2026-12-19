import type { ReactNode } from "react";

// The quiet card of /account/password: the heading, why it is asked, the form.
export function PasswordChangeCard({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-6 text-card-foreground">
      <h1 className="text-2xl leading-tight font-semibold">Cambia tu contraseña</h1>
      <p className="mt-2 mb-6 text-sm leading-normal text-muted-foreground">
        Necesitas una contraseña nueva antes de continuar.
      </p>
      {children}
    </div>
  );
}
