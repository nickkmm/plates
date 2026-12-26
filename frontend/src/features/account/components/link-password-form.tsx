"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { FormBanner } from "@/components/form-banner";
import { describedByOf, FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/features/account/components/password-input";
import { type LinkPasswordValues, linkPasswordSchema } from "@/features/account/schemas";

const NEW_PASSWORD_HINT = "Al menos 10 caracteres.";

type LinkPasswordFormProps = {
  onSubmit: (values: LinkPasswordValues) => void;
  pending?: boolean;
  error?: string | null;
};

export function LinkPasswordForm({ onSubmit, pending = false, error = null }: LinkPasswordFormProps) {
  const id = useId();
  const ids = { next: `${id}-new`, confirm: `${id}-confirm` };
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LinkPasswordValues>({
    resolver: zodResolver(linkPasswordSchema),
    mode: "onTouched",
    defaultValues: { new_password: "", new_password_confirm: "" },
  });
  const message = { next: errors.new_password?.message, confirm: errors.new_password_confirm?.message };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
      {error && <FormBanner message={error} />}
      <FormField id={ids.next} label="Nueva contraseña" error={message.next} hint={NEW_PASSWORD_HINT}>
        <PasswordInput
          id={ids.next}
          autoComplete="new-password"
          aria-invalid={message.next ? true : undefined}
          aria-describedby={describedByOf(ids.next, message.next, NEW_PASSWORD_HINT)}
          {...register("new_password")}
        />
      </FormField>
      <FormField id={ids.confirm} label="Repite la nueva contraseña" error={message.confirm}>
        <PasswordInput
          id={ids.confirm}
          autoComplete="new-password"
          aria-invalid={message.confirm ? true : undefined}
          aria-describedby={describedByOf(ids.confirm, message.confirm)}
          {...register("new_password_confirm")}
        />
      </FormField>
      <Button type="submit" variant="primary" loading={pending} className="w-full">
        {pending ? "Guardando contraseña…" : "Guardar contraseña"}
      </Button>
    </form>
  );
}
