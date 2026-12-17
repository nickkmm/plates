import type { ReactNode } from "react";
import { CompanyHeader } from "@/features/declarations/components/company-header";

// The public page around the form, the same while it loads or fails.
export function DeclarationFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <CompanyHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 pt-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl leading-tight">Declaración juramentada</h1>
          <p className="leading-normal text-muted-foreground">Solicitud de duplicado de placas por deterioro o pérdida</p>
        </div>
        {children}
      </main>
      <footer className="mx-auto w-full max-w-2xl px-4 py-6 text-sm leading-normal text-muted-foreground">
        La huella se toma en el mostrador si INGSE la requiere.
      </footer>
    </div>
  );
}
