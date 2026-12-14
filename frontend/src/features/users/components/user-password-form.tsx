"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId } from "react";
import { useForm } from "react-hook-form";
import { describedByOf, FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormBanner } from "@/features/users/components/form-banner";
import {
  EMPTY_PASSWORD_VALUES,
  type PasswordFormValues,
  type PasswordSet,
  type UserFormField,
  passwordSchema,
  placeApiError,
} from "@/features/users/schemas";
import type { ApiError } from "@/lib/api/errors";

const FIELDS: readonly UserFormField[] = ["password", "password_confirm"];
const PASSWORD_HINT = "Al menos 10 caracteres.";

type UserPasswordFormProps = {
  onSubmit: (body: PasswordSet) => void;
  /** The last failed change: field errors go under their fields, the rest in one banner. */
  error?: ApiError | null;
  pending?: boolean;
  /** Bumped after each saved password: the fields start empty again. */
  savedCount?: number;
};

// "Cambiar contraseña" of the edit panel, independent of the roles form.
export function UserPasswordForm({ onSubmit, error = null, pending = false, savedCount = 0 }: UserPasswordFormProps) {
  const id = useId();
  const ids = { title: `${id}-title`, password: `${id}-password`, confirm: `${id}-confirm` };
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    mode: "onTouched",
    defaultValues: EMPTY_PASSWORD_VALUES,
  });

  useEffect(() => {
    if (savedCount > 0) reset(EMPTY_PASSWORD_VALUES);
  }, [savedCount, reset]);

  useEffect(() => {
    if (!error) return;
    for (const [field, message] of Object.entries(placeApiError(error, FIELDS).fields)) {
      setError(field as keyof PasswordFormValues, { type: "server", message }, { shouldFocus: true });
    }
  }, [error, setError]);
  const banner = error ? placeApiError(error, FIELDS).banner : null;
  const message = { password: errors.password?.message, confirm: errors.password_confirm?.message };

  return (
    <form noValidate aria-labelledby={ids.title} onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <h3 id={ids.title} className="text-base font-semibold text-foreground">
        Cambiar contraseña
      </h3>
      {banner && <FormBanner message={banner} />}
      <fieldset disabled={pending} className="contents">
        <FormField id={ids.password} label="Nueva contraseña" error={message.password} hint={PASSWORD_HINT}>
          <Input
            id={ids.password}
            type="password"
            autoComplete="new-password"
            className="h-11"
            aria-invalid={message.password ? true : undefined}
            aria-describedby={describedByOf(ids.password, message.password, PASSWORD_HINT)}
            {...register("password")}
          />
        </FormField>
        <FormField id={ids.confirm} label="Repite la contraseña" error={message.confirm}>
          <Input
            id={ids.confirm}
            type="password"
            autoComplete="new-password"
            className="h-11"
            aria-invalid={message.confirm ? true : undefined}
            aria-describedby={describedByOf(ids.confirm, message.confirm)}
            {...register("password_confirm")}
          />
        </FormField>
      </fieldset>
      <div className="flex justify-end">
        <Button type="submit" variant="ghost" loading={pending}>
          Cambiar contraseña
        </Button>
      </div>
    </form>
  );
}
