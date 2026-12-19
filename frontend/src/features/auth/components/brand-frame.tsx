import type { ReactNode } from "react";
import { BrandPanel } from "@/features/auth/components/brand-panel";

// The INGSE frame of the pages outside the staff shell (login, password
// change, portal): the brand panel, a thin yellow divider, then the content,
// with an optional action (Cerrar sesión) at the top right of the content side.
// On narrow screens the panel is a compact header above the content.
export function BrandFrame({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <main className="flex flex-1 flex-col md:flex-row">
      <BrandPanel slogan="Una buena señal para ti" footer="Señalización vial en Palmira desde 1987." />
      <div aria-hidden="true" className="h-px shrink-0 bg-brand-yellow md:h-auto md:w-px" />
      <section className="flex flex-1 flex-col bg-background">
        {action && <div className="flex justify-end px-4 pt-4 md:px-8">{action}</div>}
        <div className="flex flex-1 items-start justify-center px-4 py-8 md:items-center md:px-8">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </section>
    </main>
  );
}
