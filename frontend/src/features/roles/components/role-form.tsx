"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { type ReactNode, useEffect, useId, useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { FormBanner } from "@/components/form-banner";
import { describedByOf, FormField } from "@/components/form-field";
import { Input } from "@/components/ui/input";
import { PermissionGroups } from "@/features/roles/components/permission-groups";
import {
  ADMIN_ROLE,
  EMPTY_ROLE_VALUES,
  type Permission,
  type RoleDetail,
  type RoleFormInput,
  type RoleFormValues,
  groupPermissions,
  placeRoleApiError,
  roleFormSchema,
} from "@/features/roles/schemas";
import type { ApiError } from "@/lib/api/errors";

const SYSTEM_LABEL_HINT = "El nombre de un rol del sistema no se cambia.";
const ADMIN_NOTE = "El rol Administrador siempre tiene todos los permisos y no se puede editar.";

type RoleFormProps = {
  /** The form's id: a submit button outside it points at it (form="..."). */
  formId: string;
  permissions: readonly Permission[];
  /** The stored role; none on create. admin is read-only, a system role keeps its label. */
  role?: RoleDetail;
  onSubmit: (values: RoleFormValues) => void;
  /** The last failed save or delete: field errors go under their fields, the rest in one banner. */
  error?: ApiError | null;
  pending?: boolean;
  /** The form's own actions, under the fields. */
  children?: ReactNode;
};

function toValues(role?: RoleDetail): RoleFormInput {
  return role ? { label: role.label, permissions: role.permissions } : EMPTY_ROLE_VALUES;
}

// "Nombre del rol" and the grouped permissions, validated on blur and on
// submit with the rules of app/auth/service.py. A saved role resets it.
export function RoleForm({ formId, permissions, role, onSubmit, error = null, pending = false, children }: RoleFormProps) {
  const id = useId();
  const ids = { label: `${id}-label`, permissions: `${id}-permissions` };
  const readOnly = role?.name === ADMIN_ROLE;
  const labelLocked = role?.is_system === true;
  const groups = useMemo(() => groupPermissions(permissions), [permissions]);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<RoleFormInput, unknown, RoleFormValues>({
    resolver: zodResolver(roleFormSchema),
    // Validate a field when it first loses focus, then on every change.
    mode: "onTouched",
    defaultValues: toValues(role),
  });

  // A saved role comes back as a new object: the form starts from it.
  useEffect(() => {
    if (role) reset(toValues(role));
  }, [role, reset]);

  useEffect(() => {
    if (!error) return;
    for (const [field, message] of Object.entries(placeRoleApiError(error).fields)) {
      setError(field as keyof RoleFormInput, { type: "server", message }, { shouldFocus: true });
    }
  }, [error, setError]);
  const banner = error ? placeRoleApiError(error).banner : null;
  const labelError = errors.label?.message;
  const labelHint = labelLocked ? SYSTEM_LABEL_HINT : undefined;

  return (
    <form id={formId} noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      {banner && <FormBanner message={banner} />}
      {readOnly && <p className="text-sm leading-normal text-muted-foreground">{ADMIN_NOTE}</p>}
      <FormField id={ids.label} label="Nombre del rol" error={labelError} hint={labelHint}>
        {labelLocked ? (
          <Input
            id={ids.label}
            value={role?.label}
            disabled
            className="h-11"
            aria-describedby={describedByOf(ids.label, labelError, labelHint)}
          />
        ) : (
          <Input
            id={ids.label}
            autoComplete="off"
            disabled={pending}
            className="h-11"
            aria-invalid={labelError ? true : undefined}
            aria-describedby={describedByOf(ids.label, labelError)}
            {...register("label")}
          />
        )}
      </FormField>
      <Controller
        control={control}
        name="permissions"
        render={({ field }) => (
          <PermissionGroups
            id={ids.permissions}
            ref={field.ref}
            groups={groups}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={errors.permissions?.message}
            disabled={pending || readOnly}
          />
        )}
      />
      {children}
    </form>
  );
}
