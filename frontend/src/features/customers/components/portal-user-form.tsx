"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { FormBanner } from "@/components/form-banner";
import { describedByOf, FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  type PortalUserField,
  type PortalUserFormValues,
  placePortalUserError,
  portalInvitationSchema,
  portalUserSchema,
} from "@/features/customers/schemas";
import type { ApiError } from "@/lib/api/errors";

const EMAIL_HINT = "Con este correo ingresa al portal.";
const PASSWORD_HINT = "Al menos 10 caracteres. Tendrá que cambiarla la primera vez que ingrese.";

type PortalUserFormProps = {
  id: string;
  suggestedEmail?: string;
  onInvite: (email: string) => void;
  onCreate: (values: PortalUserFormValues) => void;
  onSwitchMode?: () => void;
  error?: ApiError | null;
  pending?: boolean;
};

export function PortalUserForm({
  id,
  suggestedEmail = "",
  onInvite,
  onCreate,
  onSwitchMode,
  error = null,
  pending = false,
}: PortalUserFormProps) {
  const ids = { email: `${id}-email`, password: `${id}-password` };
  const [withPassword, setWithPassword] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<PortalUserFormValues>({
    resolver: zodResolver(withPassword ? portalUserSchema : portalInvitationSchema),
    mode: "onTouched",
    defaultValues: { email: suggestedEmail, temporary_password: "" },
  });

  useEffect(() => {
    if (!error) return;
    for (const [field, message] of Object.entries(placePortalUserError(error).fields)) {
      setError(field as PortalUserField, { type: "server", message }, { shouldFocus: true });
    }
  }, [error, setError]);
  const banner = error ? placePortalUserError(error).banner : null;

  const message = { email: errors.email?.message, password: errors.temporary_password?.message };

  function submit(values: PortalUserFormValues) {
    if (withPassword) onCreate(values);
    else onInvite(values.email);
  }

  function switchMode() {
    clearErrors("temporary_password");
    onSwitchMode?.();
    setWithPassword((current) => !current);
  }

  return (
    <form noValidate onSubmit={handleSubmit(submit)} className="flex flex-col gap-4">
      {banner && <FormBanner message={banner} />}
      <fieldset disabled={pending} className="contents">
        <FormField id={ids.email} label="Correo" error={message.email} hint={EMAIL_HINT}>
          <Input
            id={ids.email}
            type="email"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="h-11"
            aria-invalid={message.email ? true : undefined}
            aria-describedby={describedByOf(ids.email, message.email, EMAIL_HINT)}
            {...register("email")}
          />
        </FormField>
        {withPassword && (
          <FormField id={ids.password} label="Contraseña temporal" error={message.password} hint={PASSWORD_HINT}>
            <Input
              id={ids.password}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="h-11"
              aria-invalid={message.password ? true : undefined}
              aria-describedby={describedByOf(ids.password, message.password, PASSWORD_HINT)}
              {...register("temporary_password")}
            />
          </FormField>
        )}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={pending}>
          {withPassword ? "Crear usuario" : "Enviar invitación"}
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={switchMode}>
          {withPassword ? "Invitar por correo" : "Usar contraseña temporal"}
        </Button>
      </div>
    </form>
  );
}
