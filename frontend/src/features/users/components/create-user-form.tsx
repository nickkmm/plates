"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId } from "react";
import { Controller, useForm } from "react-hook-form";
import { describedByOf, FormField } from "@/components/form-field";
import { Input } from "@/components/ui/input";
import { FormBanner } from "@/features/users/components/form-banner";
import { RoleCheckboxes } from "@/features/users/components/role-checkboxes";
import {
  type CreateUserFormInput,
  type CreateUserFormValues,
  EMPTY_CREATE_VALUES,
  type Role,
  type UserCreate,
  type UserFormField,
  createUserSchema,
  placeApiError,
} from "@/features/users/schemas";
import type { ApiError } from "@/lib/api/errors";

const FIELDS: readonly UserFormField[] = ["username", "password", "password_confirm", "roles"];
const USERNAME_HINT = "De 3 a 50 caracteres: letras, números, punto, guion o guion bajo.";
const PASSWORD_HINT = "Al menos 10 caracteres.";

type CreateUserFormProps = {
  /** The id the footer's submit button points at (form="..."). */
  formId: string;
  roles: readonly Role[];
  onSubmit: (body: UserCreate) => void;
  /** The last failed save: field errors go under their fields, the rest in one banner. */
  error?: ApiError | null;
  pending?: boolean;
};

// The "Nuevo usuario" form, validated on blur and on submit with the rules
// of app/auth/service.py. Mount a new one (a new key) to start empty again.
export function CreateUserForm({ formId, roles, onSubmit, error = null, pending = false }: CreateUserFormProps) {
  const id = useId();
  const ids = { username: `${id}-username`, password: `${id}-password`, confirm: `${id}-confirm`, roles: `${id}-roles` };
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<CreateUserFormInput, unknown, CreateUserFormValues>({
    resolver: zodResolver(createUserSchema),
    // Validate a field when it first loses focus, then on every change.
    mode: "onTouched",
    defaultValues: EMPTY_CREATE_VALUES,
  });

  useEffect(() => {
    if (!error) return;
    for (const [field, message] of Object.entries(placeApiError(error, FIELDS).fields)) {
      setError(field as keyof CreateUserFormInput, { type: "server", message }, { shouldFocus: true });
    }
  }, [error, setError]);
  const banner = error ? placeApiError(error, FIELDS).banner : null;

  const message = {
    username: errors.username?.message,
    password: errors.password?.message,
    confirm: errors.password_confirm?.message,
    roles: errors.roles?.message,
  };
  const invalid = (field: keyof typeof message) => (message[field] ? true : undefined);

  return (
    <form id={formId} noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      {banner && <FormBanner message={banner} />}
      <fieldset disabled={pending} className="contents">
        <FormField id={ids.username} label="Usuario" error={message.username} hint={USERNAME_HINT}>
          <Input
            id={ids.username}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className="h-11"
            aria-invalid={invalid("username")}
            aria-describedby={describedByOf(ids.username, message.username, USERNAME_HINT)}
            {...register("username")}
          />
        </FormField>
        <FormField id={ids.password} label="Contraseña" error={message.password} hint={PASSWORD_HINT}>
          <Input
            id={ids.password}
            type="password"
            autoComplete="new-password"
            className="h-11"
            aria-invalid={invalid("password")}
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
            aria-invalid={invalid("confirm")}
            aria-describedby={describedByOf(ids.confirm, message.confirm)}
            {...register("password_confirm")}
          />
        </FormField>
        <Controller
          control={control}
          name="roles"
          render={({ field }) => (
            <RoleCheckboxes
              id={ids.roles}
              ref={field.ref}
              roles={roles}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              error={message.roles}
              disabled={pending}
            />
          )}
        />
      </fieldset>
    </form>
  );
}
