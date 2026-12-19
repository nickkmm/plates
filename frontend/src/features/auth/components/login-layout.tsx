import { BrandFrame } from "@/features/auth/components/brand-frame";

// The login screen: the brand frame with the heading and the form.
export function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <BrandFrame>
      <h1 className="text-2xl leading-tight font-semibold">Iniciar sesión</h1>
      <p className="mt-2 mb-6 text-sm leading-normal text-muted-foreground">Ingresa con tu usuario del sistema.</p>
      {children}
    </BrandFrame>
  );
}
