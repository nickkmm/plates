import type { ReactNode } from "react";
import { EmptyState } from "@/components/empty-state";
import { SkeletonText } from "@/components/skeleton-variants";
import { Button } from "@/components/ui/button";
import { PortalUserRow } from "@/features/customers/components/portal-user-row";
import type { PortalUser } from "@/features/customers/schemas";

type PortalUsersListProps = {
  users: PortalUser[];
  loading?: boolean;
  /** The load error's message, with a retry. */
  error?: string | null;
  onRetry?: () => void;
  /** The user whose Desactivar or Activar is on its way. */
  pendingUserId?: number | null;
  onToggleActive: (user: PortalUser) => void;
  invitingUserId?: number | null;
  onInviteAgain?: (user: PortalUser) => void;
  /** The next step when there are no users yet. */
  emptyAction?: ReactNode;
};

// The customer's portal users, one row each.
export function PortalUsersList({
  users,
  loading = false,
  error = null,
  onRetry,
  pendingUserId = null,
  onToggleActive,
  invitingUserId = null,
  onInviteAgain,
  emptyAction,
}: PortalUsersListProps) {
  if (error) {
    return (
      <div className="rounded-lg border">
        <EmptyState
          message={error}
          action={
            <Button variant="ghost" onClick={onRetry}>
              Reintentar
            </Button>
          }
        />
      </div>
    );
  }
  if (loading) return <SkeletonText lines={3} label="Cargando usuarios del portal" />;
  if (users.length === 0) {
    return (
      <div className="rounded-lg border border-dashed">
        <EmptyState message="Este cliente aún no tiene usuarios del portal." action={emptyAction} />
      </div>
    );
  }
  return (
    <ul aria-label="Usuarios del portal" className="divide-y rounded-lg border">
      {users.map((user) => (
        <PortalUserRow
          key={user.id}
          user={user}
          pending={pendingUserId === user.id}
          onToggleActive={onToggleActive}
          inviting={invitingUserId === user.id}
          onInviteAgain={onInviteAgain}
        />
      ))}
    </ul>
  );
}
