"use client";

import { useId, useState } from "react";
import { toastError, toastSuccess } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { useCreatePortalUser } from "@/features/customers/api/use-create-portal-user";
import { useInvitePortalUser, useInvitePortalUserAgain } from "@/features/customers/api/use-invite-portal-user";
import { usePortalUsers } from "@/features/customers/api/use-portal-users";
import { useSetPortalUserActive } from "@/features/customers/api/use-set-portal-user-active";
import { PortalCredentials } from "@/features/customers/components/portal-credentials";
import { PortalIneligible } from "@/features/customers/components/portal-ineligible";
import { PortalInvitationBox } from "@/features/customers/components/portal-invitation-box";
import { PortalUserForm } from "@/features/customers/components/portal-user-form";
import { PortalUsersList } from "@/features/customers/components/portal-users-list";
import {
  type Customer,
  type PortalIneligibility,
  type PortalInvitation,
  type PortalUser,
  type PortalUserFormValues,
  portalIneligibility,
  portalUserCount,
  unusedCustomerEmail,
} from "@/features/customers/schemas";

type Handout =
  | { kind: "password"; username: string; password: string }
  | { kind: "invitation"; invitation: PortalInvitation };

type PortalAccessProps = {
  /** The stored customer (not the form's unsaved values). */
  customer: Customer;
  onEditField: (field: PortalIneligibility["field"]) => void;
};

export function PortalAccess({ customer, onEditField }: PortalAccessProps) {
  const formId = useId();
  const users = usePortalUsers(customer.id);
  const create = useCreatePortalUser();
  const invite = useInvitePortalUser();
  const inviteAgain = useInvitePortalUserAgain();
  const setActive = useSetPortalUserActive();
  const [handout, setHandout] = useState<Handout | null>(null);
  const ineligible = portalIneligibility(customer);

  function createUser(values: PortalUserFormValues) {
    invite.reset();
    create.mutate(
      { customerId: customer.id, body: values },
      {
        onSuccess: (user) => {
          setHandout({ kind: "password", username: user.username, password: values.temporary_password });
          create.reset();
        },
      },
    );
  }

  function inviteUser(email: string) {
    create.reset();
    invite.mutate(
      { customerId: customer.id, email },
      {
        onSuccess: (invitation) => {
          setHandout({ kind: "invitation", invitation });
          invite.reset();
        },
      },
    );
  }

  function inviteUserAgain(user: PortalUser) {
    inviteAgain.mutate(
      { customerId: customer.id, userId: user.id },
      {
        onSuccess: (invitation) => {
          setHandout({ kind: "invitation", invitation });
          inviteAgain.reset();
        },
        onError: (error) => toastError(error.message),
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

  function copy(value: string, copied: string) {
    navigator.clipboard.writeText(value).then(
      () => toastSuccess(copied),
      () => toastError("No pudimos copiar. Selecciona el texto y cópialo a mano."),
    );
  }

  const emailId = `${formId}-email`;
  const list = users.data ?? [];
  const suggestedEmail = unusedCustomerEmail(customer, list);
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
      {handout?.kind === "password" ? (
        <PortalCredentials
          username={handout.username}
          temporaryPassword={handout.password}
          onCopy={(value, what) => copy(value, what === "password" ? "Copiada" : "Copiado")}
          onDone={() => setHandout(null)}
        />
      ) : handout ? (
        <PortalInvitationBox
          key={handout.invitation.link}
          invitation={handout.invitation}
          onCopy={(link) => copy(link, "Enlace copiado")}
          onDone={() => setHandout(null)}
        />
      ) : ineligible ? (
        <PortalIneligible reason={ineligible} onEditField={onEditField} />
      ) : (
        <PortalUserForm
          key={suggestedEmail}
          id={formId}
          suggestedEmail={suggestedEmail}
          onInvite={inviteUser}
          onCreate={createUser}
          error={invite.error ?? create.error}
          pending={invite.isPending || create.isPending}
        />
      )}
      <PortalUsersList
        users={list}
        loading={users.isPending}
        error={users.error?.message ?? null}
        onRetry={() => void users.refetch()}
        pendingUserId={setActive.isPending ? setActive.variables.userId : null}
        onToggleActive={(user) => changeActive(user, !user.active, true)}
        invitingUserId={inviteAgain.isPending ? inviteAgain.variables.userId : null}
        onInviteAgain={inviteUserAgain}
        emptyAction={
          !ineligible &&
          !handout && (
            <Button variant="ghost" size="sm" onClick={() => document.getElementById(emailId)?.focus()}>
              Invitar al primer usuario
            </Button>
          )
        }
      />
    </section>
  );
}
