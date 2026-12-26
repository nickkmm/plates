"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { Button } from "@/components/ui/button";
import { useSetLinkPassword } from "@/features/account/api/use-set-link-password";
import { LinkPasswordForm } from "@/features/account/components/link-password-form";
import { PublicPageMessage } from "@/features/account/components/public-page-message";
import { useLinkToken } from "@/features/account/hooks/use-link-token";
import { publicFormMessage } from "@/features/account/schemas";
import { BrandFrame } from "@/features/auth";
import { sessionKeys } from "@/lib/auth";

export function LinkPasswordScreen() {
  const token = useLinkToken();
  return <BrandFrame>{token === null ? <SkeletonBlock label="Cargando" /> : <LinkPassword key={token} token={token} />}</BrandFrame>;
}

function LinkPassword({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const setPassword = useSetLinkPassword();

  if (setPassword.isSuccess) {
    return (
      <PublicPageMessage
        title="Tu contraseña quedó guardada"
        action={
          <Button asChild variant="primary">
            <Link href="/login">Iniciar sesión</Link>
          </Button>
        }
      >
        <p>Ingresa al portal con tu correo y tu contraseña nueva.</p>
      </PublicPageMessage>
    );
  }
  if (token === "") {
    return (
      <DeadLink title="Al enlace le falta una parte">
        <p>Ábrelo de nuevo desde el mensaje que recibiste, o cópialo completo.</p>
      </DeadLink>
    );
  }
  if (setPassword.error?.code === "invalid_link") {
    return (
      <DeadLink title="Este enlace ya no sirve">
        <p>Venció, ya se usó o se reemplazó por uno más nuevo.</p>
      </DeadLink>
    );
  }
  return (
    <>
      <h1 className="text-2xl leading-tight font-semibold">Crea tu contraseña</h1>
      <p className="mt-2 mb-6 text-sm leading-normal text-muted-foreground">La usarás con tu correo para ingresar al portal.</p>
      <LinkPasswordForm
        onSubmit={({ new_password }) =>
          setPassword.mutate(
            { token, new_password },
            { onSuccess: () => queryClient.resetQueries({ queryKey: sessionKeys.me() }) },
          )
        }
        pending={setPassword.isPending}
        error={setPassword.error && publicFormMessage(setPassword.error)}
      />
    </>
  );
}

function DeadLink({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <PublicPageMessage
      title={title}
      action={
        <Button asChild variant="primary">
          <Link href="/password-reset">Pedir un enlace nuevo</Link>
        </Button>
      }
    >
      {children}
      <p>Si era una invitación, pídele a INGSE que te la reenvíe.</p>
    </PublicPageMessage>
  );
}
