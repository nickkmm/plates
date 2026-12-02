import { StatusMessage } from "@/features/shell/components/status-message";

// Same copy as Flask's no_permissions.html. Only an administrator can fix it,
// so there is no action.
export function NoPermissionState() {
  return (
    <StatusMessage
      title="Sin permisos"
      message="Tu usuario no tiene permisos asignados. Pide a un administrador que te asigne un rol."
    />
  );
}
