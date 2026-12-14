"use client";

import { useId, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EmptyState } from "@/components/empty-state";
import { SidePanel } from "@/components/side-panel";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { toastSuccess } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useDeleteRole } from "@/features/roles/api/use-delete-role";
import { usePermissions } from "@/features/roles/api/use-permissions";
import { useRole } from "@/features/roles/api/use-role";
import { useUpdateRole } from "@/features/roles/api/use-update-role";
import { DeleteRoleSection } from "@/features/roles/components/delete-role-section";
import { RoleForm } from "@/features/roles/components/role-form";
import { ADMIN_ROLE, type RoleFormValues, roleChanges } from "@/features/roles/schemas";
import { ApiError } from "@/lib/api/errors";

type RolePanelProps = { name: string; open: boolean; onClose: () => void };

// The side panel of one role (?role=<name>): its label and permissions, and
// "Eliminar rol". It stays open after a save; a delete closes it.
export function RolePanel({ name, open, onClose }: RolePanelProps) {
  const formId = useId();
  const role = useRole(name, open);
  const permissions = usePermissions();
  const update = useUpdateRole();
  const remove = useDeleteRole();
  const [confirming, setConfirming] = useState(false);
  // The last loaded role stays on screen while the panel closes after a delete.
  const [shown, setShown] = useState(role.data);
  if (role.data && role.data !== shown) setShown(role.data);

  const notFound = role.error instanceof ApiError && role.error.status === 404;
  const loadError = role.error ?? permissions.error;

  function save(values: RoleFormValues) {
    if (!shown) return;
    remove.reset();
    const changes = roleChanges(shown, values);
    // Nothing changed: what is on screen is already what is stored.
    if (Object.keys(changes).length === 0) {
      toastSuccess("Cambios guardados");
      return;
    }
    update.mutate({ name, changes }, { onSuccess: () => toastSuccess("Cambios guardados") });
  }

  function confirmDelete() {
    update.reset();
    remove.mutate(name, {
      onSuccess: () => {
        toastSuccess("Rol eliminado");
        setConfirming(false);
        onClose();
      },
      onError: () => setConfirming(false),
    });
  }

  let body;
  if (shown && permissions.data) {
    const editable = shown.name !== ADMIN_ROLE;
    body = (
      <div className="flex flex-col gap-8">
        <RoleForm
          formId={formId}
          permissions={permissions.data}
          role={shown}
          onSubmit={save}
          error={update.error ?? remove.error}
          pending={update.isPending}
        >
          {editable && (
            <div className="flex justify-end">
              <Button type="submit" variant="primary" loading={update.isPending}>
                Guardar cambios
              </Button>
            </div>
          )}
        </RoleForm>
        {editable && <DeleteRoleSection role={shown} onDelete={() => setConfirming(true)} />}
      </div>
    );
  } else if (notFound) {
    body = (
      <EmptyState
        message="No encontramos este rol"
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
              if (role.error) void role.refetch();
              if (permissions.error) void permissions.refetch();
            }}
          >
            Reintentar
          </Button>
        }
      />
    );
  } else {
    body = <SkeletonBlock label="Cargando rol" />;
  }

  return (
    <SidePanel open={open} onOpenChange={(next) => !next && onClose()} title={shown?.label ?? "Rol"}>
      {body}
      {shown && (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={`Eliminar el rol ${shown.label}`}
          description="Ningún usuario tiene este rol. No se puede deshacer."
          confirmLabel="Eliminar rol"
          onConfirm={confirmDelete}
          loading={remove.isPending}
        />
      )}
    </SidePanel>
  );
}
