"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { FormBanner } from "@/components/form-banner";
import { describedByOf, FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type PasswordResetValues, passwordResetSchema } from "@/features/account/schemas";

type PasswordResetFormProps = {
  onSubmit: (values: PasswordResetValues) => void;
  pending?: boolean;
  error?: string | null;
};

export function PasswordResetForm({ onSubmit, pending = false, error = null }: PasswordResetFormProps) {
  const id = useId();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PasswordResetValues>({
    resolver: zodResolver(passwordResetSchema),
    mode: "onTouched",
    defaultValues: { email: "" },
  });
  const message = errors.email?.message;

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
      {error && <FormBanner message={error} />}
      <FormField id={id} label="Correo" error={message}>
        <Input
          id={id}
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          className="h-11"
          aria-invalid={message ? true : undefined}
          aria-describedby={describedByOf(id, message)}
          {...register("email")}
        />
      </FormField>
      <Button type="submit" variant="primary" loading={pending} className="w-full">
        {pending ? "Enviando enlace…" : "Enviar enlace"}
      </Button>
    </form>
  );
}
