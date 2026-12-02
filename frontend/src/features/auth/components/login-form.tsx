"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginSchema, type LoginValues } from "@/features/auth/schemas";

type LoginFormProps = {
  onSubmit: (values: LoginValues) => void;
  pending?: boolean;
  // The message of the last failed sign-in, shown in one banner.
  error?: string | null;
  // The API refused the credentials: the password is cleared and focused.
  passwordRejected?: boolean;
};

export function LoginForm({ onSubmit, pending = false, error = null, passwordRejected = false }: LoginFormProps) {
  const id = useId();
  const {
    register,
    handleSubmit,
    setFocus,
    resetField,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  useEffect(() => {
    if (!passwordRejected) return;
    resetField("password");
    setFocus("password");
  }, [passwordRejected, resetField, setFocus]);

  const usernameError = `${id}-username-error`;
  const passwordError = `${id}-password-error`;

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-danger bg-danger-tint px-3 py-2.5 text-sm text-danger"
        >
          {error}
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-username`}>Usuario</Label>
        <Input
          id={`${id}-username`}
          autoComplete="username"
          autoFocus
          autoCapitalize="none"
          spellCheck={false}
          className="h-11"
          aria-invalid={errors.username ? true : undefined}
          aria-describedby={errors.username ? usernameError : undefined}
          {...register("username")}
        />
        {errors.username && (
          <p id={usernameError} className="text-sm text-danger">
            {errors.username.message}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-password`}>Contraseña</Label>
        <Input
          id={`${id}-password`}
          type="password"
          autoComplete="current-password"
          className="h-11"
          aria-invalid={errors.password ? true : undefined}
          aria-describedby={errors.password ? passwordError : undefined}
          {...register("password")}
        />
        {errors.password && (
          <p id={passwordError} className="text-sm text-danger">
            {errors.password.message}
          </p>
        )}
      </div>
      <Button type="submit" variant="primary" loading={pending} className="w-full">
        {pending ? "Iniciando sesión…" : "Iniciar sesión"}
      </Button>
    </form>
  );
}
