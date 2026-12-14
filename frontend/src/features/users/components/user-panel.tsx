"use client";

import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { SidePanel } from "@/components/side-panel";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { toastSuccess } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useRoles } from "@/features/users/api/use-roles";
import { useSetUserPassword } from "@/features/users/api/use-set-user-password";
import { useUpdateUser } from "@/features/users/api/use-update-user";
import { useUser } from "@/features/users/api/use-user";
import { UserEditForm } from "@/features/users/components/user-edit-form";
import { UserPasswordForm } from "@/features/users/components/user-password-form";
import type { PasswordSet, UserChanges } from "@/features/users/schemas";
import { ApiError } from "@/lib/api/errors";

type UserPanelProps = { userId: number; open: boolean; onClose: () => void };

// The side panel of one user (?user=<id>): its roles and active state, and
// its password, as two independent forms. It stays open after each save.
export function UserPanel({ userId, open, onClose }: UserPanelProps) {
  const user = useUser(userId);
  const roles = useRoles();
  const update = useUpdateUser();
  const password = useSetUserPassword();
  const [passwordsSaved, setPasswordsSaved] = useState(0);

  const data = user.data;
  const notFound = user.error instanceof ApiError && user.error.status === 404;
  const loadError = user.error ?? roles.error;

  function save(changes: UserChanges) {
    // Nothing changed: what is on screen is already what is stored.
    if (Object.keys(changes).length === 0) {
      toastSuccess("Cambios guardados");
      return;
    }
    update.mutate({ id: userId, changes }, { onSuccess: () => toastSuccess("Cambios guardados") });
  }

  function savePassword(body: PasswordSet) {
    password.mutate(
      { id: userId, body },
      {
        onSuccess: () => {
          setPasswordsSaved((count) => count + 1);
          toastSuccess("Contraseña actualizada");
        },
      },
    );
  }

  let body;
  if (data && roles.data) {
    body = (
      <div className="flex flex-col gap-8">
        <UserEditForm user={data} roles={roles.data} onSubmit={save} error={update.error} pending={update.isPending} />
        <div className="border-t pt-6">
          <UserPasswordForm
            onSubmit={savePassword}
            error={password.error}
            pending={password.isPending}
            savedCount={passwordsSaved}
          />
        </div>
      </div>
    );
  } else if (notFound) {
    body = (
      <EmptyState
        message="No encontramos este usuario"
        action={
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
        }
      />
    );
  } else if (loadError) {
    body = (
      <EmptyState
        message={loadError.message}
        action={
          <Button
            variant="ghost"
            onClick={() => {
              if (user.error) void user.refetch();
              if (roles.error) void roles.refetch();
            }}
          >
            Reintentar
          </Button>
        }
      />
    );
  } else {
    body = <SkeletonBlock label="Cargando usuario" />;
  }

  return (
    <SidePanel
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={data?.username ?? "Usuario"}
      description={data ? (data.active ? "Activo" : "Inactivo") : undefined}
    >
      {body}
    </SidePanel>
  );
}
