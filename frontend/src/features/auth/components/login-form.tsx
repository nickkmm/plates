"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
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
  const [showPassword, setShowPassword] = useState(false);
  const {
    register,
    handleSubmit,
    setFocus,
    resetField,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    // Validate a field when it first loses focus, then on every keystroke.
    mode: "onTouched",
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
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-danger bg-danger-tint px-3 py-2.5 text-sm leading-normal text-danger"
        >
          {error}
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-username`}>Usuario o correo</Label>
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
          <p id={usernameError} className="text-sm leading-normal text-danger">
            {errors.username.message}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-password`}>Contraseña</Label>
        <div className="relative">
          <Input
            id={`${id}-password`}
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            className="h-11 pr-11"
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={errors.password ? passwordError : undefined}
            {...register("password")}
          />
          <button
            type="button"
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((shown) => !shown)}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-muted-foreground outline-none hover:text-foreground focus-visible:text-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-[-6px] focus-visible:outline-foreground"
          >
            {showPassword ? <EyeOffIcon className="size-5" aria-hidden="true" /> : <EyeIcon className="size-5" aria-hidden="true" />}
          </button>
        </div>
        {errors.password && (
          <p id={passwordError} className="text-sm leading-normal text-danger">
            {errors.password.message}
          </p>
        )}
      </div>
      <Button type="submit" variant="primary" loading={pending} className="w-full">
        {pending ? "Iniciando sesión…" : "Entrar"}
      </Button>
      <Link
        href="/password-reset"
        className="inline-flex min-h-11 items-center self-start rounded-sm text-sm font-medium underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        ¿Olvidaste tu contraseña?
      </Link>
    </form>
  );
}
