"use client";

import { useId, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { SidePanel } from "@/components/side-panel";
import { SkeletonBlock } from "@/components/skeleton-variants";
import { toastSuccess } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useCreateUser } from "@/features/users/api/use-create-user";
import { useRoles } from "@/features/users/api/use-roles";
import { CreateUserForm } from "@/features/users/components/create-user-form";
import type { UserCreate } from "@/features/users/schemas";

type CreateUserPanelProps = { open: boolean; onClose: () => void };

// The side panel that creates a user (?user=new). A save closes it and starts
// the next form empty; a failed one keeps what was typed.
export function CreateUserPanel({ open, onClose }: CreateUserPanelProps) {
  const formId = useId();
  const roles = useRoles();
  const create = useCreateUser();
  // A new key mounts an empty form after each save.
  const [formKey, setFormKey] = useState(0);

  function close() {
    create.reset();
    onClose();
  }

  function save(body: UserCreate) {
    create.mutate(body, {
      onSuccess: () => {
        toastSuccess("Usuario creado");
        setFormKey((key) => key + 1);
        create.reset();
        onClose();
      },
    });
  }

  let body;
  if (roles.data) {
    body = (
      <CreateUserForm
        key={formKey}
        formId={formId}
        roles={roles.data}
        onSubmit={save}
        error={create.error}
        pending={create.isPending}
      />
    );
  } else if (roles.error) {
    body = (
      <EmptyState
        message={roles.error.message}
        action={
          <Button variant="ghost" onClick={() => void roles.refetch()}>
            Reintentar
          </Button>
        }
      />
    );
  } else {
    body = <SkeletonBlock label="Cargando roles" />;
  }

  return (
    <SidePanel
      open={open}
      onOpenChange={(next) => !next && close()}
      title="Nuevo usuario"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={create.isPending}>
            Crear usuario
          </Button>
        </>
      }
    >
      {body}
    </SidePanel>
  );
}
