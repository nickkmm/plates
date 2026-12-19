"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId } from "react";
import { useForm } from "react-hook-form";
import { FormBanner } from "@/components/form-banner";
import { describedByOf, FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/features/account/components/password-input";
import {
  EMPTY_PASSWORD_CHANGE,
  type PasswordChangeField,
  type PasswordChangeValues,
  passwordChangeSchema,
  placePasswordChangeError,
} from "@/features/account/schemas";
import type { ApiError } from "@/lib/api/errors";

const NEW_PASSWORD_HINT = "Al menos 10 caracteres.";

type PasswordChangeFormProps = {
  onSubmit: (values: PasswordChangeValues) => void;
  pending?: boolean;
  /** The last failed change: field errors go under their fields, the rest in one banner. */
  error?: ApiError | null;
};

// The forced change of /account/password, validated on blur and on submit.
// A refused change clears the current password and focuses the first bad field.
export function PasswordChangeForm({ onSubmit, pending = false, error = null }: PasswordChangeFormProps) {
  const id = useId();
  const ids = { current: `${id}-current`, next: `${id}-new`, confirm: `${id}-confirm` };
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    setValue,
    formState: { errors },
  } = useForm<PasswordChangeValues>({
    resolver: zodResolver(passwordChangeSchema),
    // Validate a field when it first loses focus, then on every keystroke.
    mode: "onTouched",
    defaultValues: EMPTY_PASSWORD_CHANGE,
  });

  useEffect(() => {
    if (!error) return;
    const placed = Object.entries(placePasswordChangeError(error).fields) as [PasswordChangeField, string][];
    if (placed.length === 0) return;
    setValue("current_password", "");
    for (const [field, message] of placed) setError(field, { type: "server", message });
    setFocus(placed.some(([field]) => field === "current_password") ? "current_password" : placed[0][0]);
  }, [error, setError, setFocus, setValue]);
  const banner = error ? placePasswordChangeError(error).banner : null;

  const message = {
    current: errors.current_password?.message,
    next: errors.new_password?.message,
    confirm: errors.new_password_confirm?.message,
  };
  const invalid = (field: keyof typeof message) => (message[field] ? true : undefined);

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      {banner && <FormBanner message={banner} />}
      <FormField id={ids.current} label="Contraseña actual" error={message.current}>
        <PasswordInput
          id={ids.current}
          autoComplete="current-password"
          aria-invalid={invalid("current")}
          aria-describedby={describedByOf(ids.current, message.current)}
          {...register("current_password")}
        />
      </FormField>
      <FormField id={ids.next} label="Nueva contraseña" error={message.next} hint={NEW_PASSWORD_HINT}>
        <PasswordInput
          id={ids.next}
          autoComplete="new-password"
          aria-invalid={invalid("next")}
          aria-describedby={describedByOf(ids.next, message.next, NEW_PASSWORD_HINT)}
          {...register("new_password")}
        />
      </FormField>
      <FormField id={ids.confirm} label="Repite la nueva contraseña" error={message.confirm}>
        <PasswordInput
          id={ids.confirm}
          autoComplete="new-password"
          aria-invalid={invalid("confirm")}
          aria-describedby={describedByOf(ids.confirm, message.confirm)}
          {...register("new_password_confirm")}
        />
      </FormField>
      <Button type="submit" variant="primary" loading={pending} className="mt-1 w-full">
        {pending ? "Cambiando contraseña…" : "Cambiar contraseña"}
      </Button>
    </form>
  );
}
