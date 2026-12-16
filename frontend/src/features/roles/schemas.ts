import { z } from "zod";
import type { ApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

export type RoleSummary = components["schemas"]["RoleOut"];
export type RoleDetail = components["schemas"]["RoleDetail"];
export type RoleCreate = components["schemas"]["RoleCreate"];
/** A PATCH body: the generated type lists both keys, but an omitted key keeps its value. */
export type RoleChanges = Partial<components["schemas"]["RoleUpdate"]>;
export type Permission = components["schemas"]["PermissionOut"];

export const ADMIN_ROLE = "admin";

// The rules and messages of app/auth/service.py (ROLE_LABEL_MAX_LENGTH and
// the MSG_* constants).
export const ROLE_LABEL_MAX_LENGTH = 60;
export const BAD_ROLE_LABEL_MESSAGE = "Escribe el nombre del rol.";
export const NO_PERMISSION_MESSAGE = "Marca al menos un permiso.";
export const DELETE_SYSTEM_ROLE_MESSAGE = "No se puede eliminar un rol del sistema.";

export const roleFormSchema = z.object({
  label: z.string().trim().min(1, BAD_ROLE_LABEL_MESSAGE).max(ROLE_LABEL_MAX_LENGTH, BAD_ROLE_LABEL_MESSAGE),
  permissions: z.array(z.string()).min(1, NO_PERMISSION_MESSAGE),
});

export type RoleFormInput = z.input<typeof roleFormSchema>;
export type RoleFormValues = z.output<typeof roleFormSchema>;

export const EMPTY_ROLE_VALUES: RoleFormInput = { label: "", permissions: [] };

/** The PATCH body: only what differs from the stored role. A system role never sends its label. */
export function roleChanges(role: RoleDetail, values: RoleFormValues): RoleChanges {
  const changes: RoleChanges = {};
  if (!role.is_system && values.label !== role.label) changes.label = values.label;
  const same =
    values.permissions.length === role.permissions.length &&
    values.permissions.every((code) => role.permissions.includes(code));
  if (!same) changes.permissions = [...values.permissions].sort();
  return changes;
}

/** "Todos" for admin, otherwise "1 permiso" / "N permisos". */
export function permissionCountText(role: RoleSummary): string {
  if (role.name === ADMIN_ROLE) return "Todos";
  return role.permission_count === 1 ? "1 permiso" : `${role.permission_count} permisos`;
}

/** Why "Eliminar rol" is off for this role, or null when it can be deleted. */
export function deleteBlockedReason(role: Pick<RoleDetail, "is_system" | "user_count">): string | null {
  if (role.is_system) return DELETE_SYSTEM_ROLE_MESSAGE;
  if (role.user_count === 1) return "No se puede eliminar: 1 usuario tiene este rol.";
  if (role.user_count > 1) return `No se puede eliminar: ${role.user_count} usuarios tienen este rol.`;
  return null;
}

// The sidebar's groups (features/shell/nav.ts), by permission code prefix.
const GROUPS: readonly { label: string; prefixes: readonly string[] }[] = [
  { label: "Ventas", prefixes: ["orders", "records", "duplicates", "customers", "customer_pedidos"] },
  { label: "Producción", prefixes: ["production", "inventory"] },
  { label: "Declaraciones", prefixes: ["declarations"] },
  { label: "Administración", prefixes: ["pricing", "cash_summary", "users"] },
];
const OTHER_GROUP = "Otros";

export type PermissionGroup = { label: string; permissions: Permission[] };

/**
 * The catalog in the sidebar's groups, by the code's prefix (before the first
 * "."); an unknown prefix goes to "Otros", last. Each group keeps the catalog
 * order, and an empty group is left out.
 */
export function groupPermissions(permissions: readonly Permission[]): PermissionGroup[] {
  const groups = [...GROUPS.map((group) => ({ label: group.label, permissions: [] as Permission[] })),
    { label: OTHER_GROUP, permissions: [] as Permission[] }];
  for (const permission of permissions) {
    const prefix = permission.code.split(".")[0];
    const index = GROUPS.findIndex((group) => group.prefixes.includes(prefix));
    groups[index === -1 ? GROUPS.length : index].permissions.push(permission);
  }
  return groups.filter((group) => group.permissions.length > 0);
}

export type RoleFormField = "label" | "permissions";

export type PlacedRoleError = { fields: Partial<Record<RoleFormField, string>>; banner: string | null };

/**
 * Where an API error shows in the role form: each 400 invalid_fields message
 * under its field, a 409 role_label_exists under the label, anything else
 * (admin_role_read_only, system_role, role_in_use, invalid_body, 403, 404,
 * network) as one banner.
 */
export function placeRoleApiError(error: ApiError): PlacedRoleError {
  const isField = (field: string): field is RoleFormField => field === "label" || field === "permissions";
  if (error.code === "invalid_fields" && error.fields) {
    const entries = Object.entries(error.fields);
    if (entries.every(([field]) => isField(field))) return { fields: Object.fromEntries(entries), banner: null };
  }
  if (error.status === 409 && error.code === "role_label_exists") return { fields: { label: error.message }, banner: null };
  return { fields: {}, banner: error.message };
}
