"use client";

import { useId, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { SidePanel } from "@/components/side-panel";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { toastSuccess } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useCreateRole } from "@/features/roles/api/use-create-role";
import { usePermissions } from "@/features/roles/api/use-permissions";
import { RoleForm } from "@/features/roles/components/role-form";
import type { RoleFormValues } from "@/features/roles/schemas";

type CreateRolePanelProps = { open: boolean; onClose: () => void };

// The side panel that creates a role (?role=new). A save closes it and starts
// the next form empty; a failed one keeps what was typed.
export function CreateRolePanel({ open, onClose }: CreateRolePanelProps) {
  const formId = useId();
  const permissions = usePermissions();
  const create = useCreateRole();
  // A new key mounts an empty form after each save.
  const [formKey, setFormKey] = useState(0);

  function close() {
    create.reset();
    onClose();
  }

  function save(values: RoleFormValues) {
    create.mutate(values, {
      onSuccess: () => {
        toastSuccess("Rol creado");
        setFormKey((key) => key + 1);
        create.reset();
        onClose();
      },
    });
  }

  let body;
  if (permissions.data) {
    body = (
      <RoleForm
        key={formKey}
        formId={formId}
        permissions={permissions.data}
        onSubmit={save}
        error={create.error}
        pending={create.isPending}
      />
    );
  } else if (permissions.error) {
    body = (
      <EmptyState
        message={permissions.error.message}
        action={
          <Button variant="ghost" onClick={() => void permissions.refetch()}>
            Reintentar
          </Button>
        }
      />
    );
  } else {
    body = <SkeletonBlock label="Cargando permisos" />;
  }

  return (
    <SidePanel
      open={open}
      onOpenChange={(next) => !next && close()}
      title="Nuevo rol"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={create.isPending}>
            Crear rol
          </Button>
        </>
      }
    >
      {body}
    </SidePanel>
  );
}
