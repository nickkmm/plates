import { BrandPanel } from "@/features/auth/components/brand-panel";

// The login screen: the brand panel, stacked above the form on narrow screens.
export function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col md:flex-row">
      <BrandPanel slogan="Una buena señal para ti" />
      <section className="flex flex-1 items-center justify-center bg-background px-4 py-8 md:px-8">
        <div className="w-full max-w-sm">
          <h1 className="mb-6 text-2xl font-semibold">Iniciar sesión</h1>
          {children}
        </div>
      </section>
    </main>
  );
}
