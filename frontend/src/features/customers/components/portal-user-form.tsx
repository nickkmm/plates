"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { FormBanner } from "@/components/form-banner";
import { describedByOf, FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  EMPTY_PORTAL_USER,
  type PortalUserField,
  type PortalUserFormValues,
  placePortalUserError,
  portalUserSchema,
} from "@/features/customers/schemas";
import type { ApiError } from "@/lib/api/errors";

// The hints of the users screen's form.
const USERNAME_HINT = "De 3 a 50 caracteres: letras, números, punto, guion o guion bajo.";
const PASSWORD_HINT = "Al menos 10 caracteres.";

type PortalUserFormProps = {
  /** The prefix of the fields' ids: the Usuario input is `<id>-username`. */
  id: string;
  onSubmit: (values: PortalUserFormValues) => void;
  /** The last failed create: field errors go under their fields, the rest in one banner. */
  error?: ApiError | null;
  pending?: boolean;
};

// Crear usuario of the portal section, validated on blur and on submit with
// the users screen's rules. The typed values stay after an error.
export function PortalUserForm({ id, onSubmit, error = null, pending = false }: PortalUserFormProps) {
  const ids = { username: `${id}-username`, password: `${id}-password` };
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<PortalUserFormValues>({
    resolver: zodResolver(portalUserSchema),
    // Validate a field when it first loses focus, then on every change.
    mode: "onTouched",
    defaultValues: EMPTY_PORTAL_USER,
  });

  useEffect(() => {
    if (!error) return;
    for (const [field, message] of Object.entries(placePortalUserError(error).fields)) {
      setError(field as PortalUserField, { type: "server", message }, { shouldFocus: true });
    }
  }, [error, setError]);
  const banner = error ? placePortalUserError(error).banner : null;

  const message = { username: errors.username?.message, password: errors.temporary_password?.message };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      {banner && <FormBanner message={banner} />}
      <fieldset disabled={pending} className="contents">
        <FormField id={ids.username} label="Usuario" error={message.username} hint={USERNAME_HINT}>
          <Input
            id={ids.username}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="h-11"
            aria-invalid={message.username ? true : undefined}
            aria-describedby={describedByOf(ids.username, message.username, USERNAME_HINT)}
            {...register("username")}
          />
        </FormField>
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
      </fieldset>
      <Button type="submit" loading={pending} className="self-start">
        Crear usuario
      </Button>
    </form>
  );
}
