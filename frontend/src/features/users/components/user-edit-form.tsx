"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId } from "react";
import { Controller, useForm } from "react-hook-form";
import { errorIdOf, hintIdOf } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FormBanner } from "@/features/users/components/form-banner";
import { RoleCheckboxes } from "@/features/users/components/role-checkboxes";
import {
  type ManagedUser,
  type Role,
  type UserChanges,
  type UserEditFormValues,
  type UserFormField,
  placeApiError,
  userChanges,
  userEditSchema,
} from "@/features/users/schemas";
import type { ApiError } from "@/lib/api/errors";

const FIELDS: readonly UserFormField[] = ["roles", "active"];
const ACTIVE_HINT = "Un usuario inactivo no puede entrar.";

type UserEditFormProps = {
  user: ManagedUser;
  roles: readonly Role[];
  onSubmit: (changes: UserChanges) => void;
  /** The last failed save: a 409 goes under its field, the rest in one banner. */
  error?: ApiError | null;
  pending?: boolean;
};

function toValues(user: ManagedUser): UserEditFormValues {
  return { roles: user.roles, active: user.active };
}

// "Roles y estado" of the edit panel: the role checkboxes and the Activo
// switch. It sends only what changed; a saved user resets it.
export function UserEditForm({ user, roles, onSubmit, error = null, pending = false }: UserEditFormProps) {
  const id = useId();
  const ids = { title: `${id}-title`, roles: `${id}-roles`, active: `${id}-active` };
  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<UserEditFormValues>({
    resolver: zodResolver(userEditSchema),
    mode: "onTouched",
    defaultValues: toValues(user),
  });

  // A saved user comes back as a new object: the form starts from it.
  useEffect(() => {
    reset(toValues(user));
  }, [user, reset]);

  useEffect(() => {
    if (!error) return;
    for (const [field, message] of Object.entries(placeApiError(error, FIELDS).fields)) {
      setError(field as keyof UserEditFormValues, { type: "server", message });
    }
  }, [error, setError]);
  const banner = error ? placeApiError(error, FIELDS).banner : null;
  const activeError = errors.active?.message;

  return (
    <form
      noValidate
      aria-labelledby={ids.title}
      onSubmit={handleSubmit((values) => onSubmit(userChanges(user, values)))}
      className="flex flex-col gap-4"
    >
      <h3 id={ids.title} className="text-base font-semibold text-foreground">
        Roles y estado
      </h3>
      {banner && <FormBanner message={banner} />}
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
            error={errors.roles?.message}
            disabled={pending}
          />
        )}
      />
      <Controller
        control={control}
        name="active"
        render={({ field }) => (
          <div className="flex flex-col gap-2">
            <div className="flex min-h-11 items-center gap-3">
              <Switch
                id={ids.active}
                ref={field.ref}
                checked={field.value}
                onCheckedChange={field.onChange}
                onBlur={field.onBlur}
                disabled={pending}
                aria-invalid={activeError ? true : undefined}
                aria-describedby={activeError ? errorIdOf(ids.active) : hintIdOf(ids.active)}
              />
              <Label htmlFor={ids.active}>Activo</Label>
            </div>
            {activeError ? (
              <p id={errorIdOf(ids.active)} className="text-sm leading-normal text-danger">
                {activeError}
              </p>
            ) : (
              <p id={hintIdOf(ids.active)} className="text-sm leading-normal text-muted-foreground">
                {ACTIVE_HINT}
              </p>
            )}
          </div>
        )}
      />
      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={pending}>
          Guardar cambios
        </Button>
      </div>
    </form>
  );
}
