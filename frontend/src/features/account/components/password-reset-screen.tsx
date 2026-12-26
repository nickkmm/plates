"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useRequestPasswordReset } from "@/features/account/api/use-request-password-reset";
import { PasswordResetForm } from "@/features/account/components/password-reset-form";
import { PublicPageMessage } from "@/features/account/components/public-page-message";
import { publicFormMessage } from "@/features/account/schemas";
import { BrandFrame } from "@/features/auth";

export function PasswordResetScreen() {
  const reset = useRequestPasswordReset();
  const backToLogin = (
    <Button asChild variant="ghost">
      <Link href="/login">Volver al inicio de sesión</Link>
    </Button>
  );

  if (reset.isSuccess) {
    return (
      <BrandFrame>
        <PublicPageMessage title="Revisa tu correo" action={backToLogin}>
          <p>
            Si {reset.variables.email} tiene acceso al portal, te enviamos un enlace para crear una contraseña nueva. Vence en
            1 hora.
          </p>
          <p>
            Si no lo ves en unos minutos, revisa el correo no deseado. Si INGSE te invitó y aún no has creado tu contraseña,
            usa el enlace de la invitación.
          </p>
        </PublicPageMessage>
      </BrandFrame>
    );
  }

  return (
    <BrandFrame>
      <h1 className="text-2xl leading-tight font-semibold">Recupera tu contraseña</h1>
      <p className="mt-2 mb-6 text-sm leading-normal text-muted-foreground">
        Escribe el correo con el que ingresas al portal y te enviamos un enlace para crear una nueva.
      </p>
      <PasswordResetForm
        onSubmit={(values) => reset.mutate(values)}
        pending={reset.isPending}
        error={reset.error && publicFormMessage(reset.error)}
      />
      <p className="mt-6 mb-4 text-sm leading-normal text-muted-foreground">
        ¿Trabajas en INGSE? Pídele a un administrador que cambie tu contraseña.
      </p>
      {backToLogin}
    </BrandFrame>
  );
}
