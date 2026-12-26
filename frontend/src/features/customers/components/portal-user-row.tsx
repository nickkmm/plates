import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import type { PortalUser } from "@/features/customers/schemas";
import { formatDateTime } from "@/lib/format";

type PortalUserRowProps = {
  user: PortalUser;
  /** Desactivar or Activar is on its way for this user. */
  pending?: boolean;
  onToggleActive: (user: PortalUser) => void;
  inviting?: boolean;
  onInviteAgain?: (user: PortalUser) => void;
};

function pendingStepOf(user: PortalUser): string | null {
  if (user.invitation_pending) return "Invitación pendiente";
  return user.must_change_password ? "Debe cambiar la contraseña" : null;
}

export function PortalUserRow({ user, pending = false, onToggleActive, inviting = false, onInviteAgain }: PortalUserRowProps) {
  const action = user.active ? "Desactivar" : "Activar";
  const pendingStep = pendingStepOf(user);

  return (
    <li className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 font-semibold break-all text-foreground">{user.username}</span>
          <StatusBadge tone={user.active ? "success" : "neutral"} label={user.active ? "Activo" : "Inactivo"} />
        </div>
        <p className="text-sm text-muted-foreground">
          {user.last_login_at ? `Último ingreso ${formatDateTime(user.last_login_at)}` : "Sin ingresos todavía"}
        </p>
        {pendingStep && <StatusBadge tone="warning" label={pendingStep} wrap className="self-start" />}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-end sm:gap-3">
        {onInviteAgain && user.active && user.invitation_pending && (
          <Button
            variant="ghost"
            size="sm"
            loading={inviting}
            aria-label={`Reenviar invitación a ${user.username}`}
            onClick={() => onInviteAgain(user)}
          >
            Reenviar invitación
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          loading={pending}
          aria-label={`${action} ${user.username}`}
          onClick={() => onToggleActive(user)}
        >
          {action}
        </Button>
      </div>
    </li>
  );
}
