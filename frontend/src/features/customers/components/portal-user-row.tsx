import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import type { PortalUser } from "@/features/customers/schemas";
import { formatDateTime } from "@/lib/format";

type PortalUserRowProps = {
  user: PortalUser;
  /** Desactivar or Activar is on its way for this user. */
  pending?: boolean;
  onToggleActive: (user: PortalUser) => void;
};

// One portal user: the username, Activo/Inactivo, the last login, the pending
// password change, and Desactivar or Activar.
export function PortalUserRow({ user, pending = false, onToggleActive }: PortalUserRowProps) {
  const action = user.active ? "Desactivar" : "Activar";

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
        {user.must_change_password && (
          <StatusBadge tone="warning" label="Debe cambiar la contraseña" wrap className="self-start" />
        )}
      </div>
      <Button
        variant="ghost"
        size="sm"
        loading={pending}
        aria-label={`${action} ${user.username}`}
        onClick={() => onToggleActive(user)}
        className="self-start"
      >
        {action}
      </Button>
    </li>
  );
}
