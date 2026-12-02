import { BrandPanel } from "@/features/auth/components/brand-panel";

// The login screen: the brand panel, a thin yellow divider, then the form. On
// narrow screens the panel is a compact header above the form.
export function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col md:flex-row">
      <BrandPanel slogan="Una buena señal para ti" footer="Señalización vial en Palmira desde 1987." />
      <div aria-hidden="true" className="h-px shrink-0 bg-brand-yellow md:h-auto md:w-px" />
      <section className="flex flex-1 items-start justify-center bg-background px-4 py-8 md:items-center md:px-8">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl leading-tight font-semibold">Iniciar sesión</h1>
          <p className="mt-2 mb-6 text-sm leading-normal text-muted-foreground">Ingresa con tu usuario del sistema.</p>
          {children}
        </div>
      </section>
    </main>
  );
}
