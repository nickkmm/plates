"use client";

import { useId, useState } from "react";
import { toastError, toastSuccess } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useCreatePortalUser } from "@/features/customers/api/use-create-portal-user";
import { usePortalUsers } from "@/features/customers/api/use-portal-users";
import { useSetPortalUserActive } from "@/features/customers/api/use-set-portal-user-active";
import { PortalCredentials } from "@/features/customers/components/portal-credentials";
import { PortalIneligible } from "@/features/customers/components/portal-ineligible";
import { PortalUserForm } from "@/features/customers/components/portal-user-form";
import { PortalUsersList } from "@/features/customers/components/portal-users-list";
import {
  type Customer,
  type PortalIneligibility,
  type PortalUser,
  type PortalUserFormValues,
  portalIneligibility,
  portalUserCount,
} from "@/features/customers/schemas";

type Credentials = { username: string; password: string };

type PortalAccessProps = {
  /** The stored customer (not the form's unsaved values). */
  customer: Customer;
  onEditField: (field: PortalIneligibility["field"]) => void;
};

// Acceso al portal, under the panel's form: the portal users list, Crear
// usuario (or why the customer can't have one) and, once, the new password.
// It loads on its own and never blocks the form. The password lives only in
// this component's state: gone after Listo or when the panel closes.
export function PortalAccess({ customer, onEditField }: PortalAccessProps) {
  const formId = useId();
  const users = usePortalUsers(customer.id);
  const create = useCreatePortalUser();
  const setActive = useSetPortalUserActive();
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const ineligible = portalIneligibility(customer);

  function createUser(values: PortalUserFormValues) {
    const body = { username: values.username, temporary_password: values.temporary_password };
    create.mutate(
      { customerId: customer.id, body },
      {
        onSuccess: (user) => {
          setCredentials({ username: user.username, password: body.temporary_password });
          create.reset();
        },
      },
    );
  }

  function changeActive(user: PortalUser, active: boolean, undoable: boolean) {
    setActive.mutate(
      { customerId: customer.id, userId: user.id, active },
      {
        onSuccess: () => {
          if (active) toastSuccess("Usuario activado");
          else toastSuccess("Usuario desactivado", undoable ? { undo: { onUndo: () => changeActive(user, true, false) } } : undefined);
        },
        onError: (error) => toastError(error.message),
      },
    );
  }

  function copy(value: string, what: "username" | "password") {
    navigator.clipboard.writeText(value).then(
      () => toastSuccess(what === "password" ? "Copiada" : "Copiado"),
      () => toastError("No pudimos copiar. Selecciona el texto y cópialo a mano."),
    );
  }

  const usernameId = `${formId}-username`;
  const list = users.data ?? [];
  return (
    <section aria-labelledby={`${formId}-title`} className="flex flex-col gap-4 border-t pt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`${formId}-title`} className="text-base font-semibold text-foreground">
          Acceso al portal
        </h3>
        {users.isSuccess && list.length > 0 && (
          <span className="text-sm text-muted-foreground">{portalUserCount(list.length)}</span>
        )}
      </div>
      {credentials ? (
        <PortalCredentials
          username={credentials.username}
          temporaryPassword={credentials.password}
          onCopy={copy}
          onDone={() => setCredentials(null)}
        />
      ) : ineligible ? (
        <PortalIneligible reason={ineligible} onEditField={onEditField} />
      ) : (
        <PortalUserForm id={formId} onSubmit={createUser} error={create.error} pending={create.isPending} />
      )}
      <PortalUsersList
        users={list}
        loading={users.isPending}
        error={users.error?.message ?? null}
        onRetry={() => void users.refetch()}
        pendingUserId={setActive.isPending ? setActive.variables.userId : null}
        onToggleActive={(user) => changeActive(user, !user.active, true)}
        emptyAction={
          !ineligible &&
          !credentials && (
            <Button variant="ghost" size="sm" onClick={() => document.getElementById(usernameId)?.focus()}>
              Crear el primer usuario
            </Button>
          )
        }
      />
    </section>
  );
}
