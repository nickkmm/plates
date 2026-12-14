import { z } from "zod";
import type { ApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

export type ManagedUser = components["schemas"]["ManagedUserOut"];
export type Role = components["schemas"]["RoleOut"];
export type UserCreate = components["schemas"]["UserCreate"];
/** A PATCH body: the generated type lists both keys, but an omitted key keeps its value. */
export type UserChanges = Partial<components["schemas"]["UserUpdate"]>;
export type PasswordSet = components["schemas"]["PasswordSet"];

// The rules and messages of app/auth/service.py (USERNAME_RE,
// PASSWORD_MIN_LENGTH and the MSG_* constants).
export const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,50}$/;
export const PASSWORD_MIN_LENGTH = 10;
export const BAD_USERNAME_MESSAGE =
  "El usuario debe tener entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo.";
export const SHORT_PASSWORD_MESSAGE = `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
export const PASSWORD_MISMATCH_MESSAGE = "Las contraseñas no coinciden.";
export const NO_ROLE_MESSAGE = "Elige al menos un rol.";

const passwordFields = {
  password: z.string().min(PASSWORD_MIN_LENGTH, SHORT_PASSWORD_MESSAGE),
  password_confirm: z.string(),
};

type PasswordPair = { password: string; password_confirm: string };

// Like service.validate_password: the length first, then the match. It runs
// even when another field is invalid, so a submit shows every message.
function passwordsMatch(values: PasswordPair): boolean {
  return values.password.length < PASSWORD_MIN_LENGTH || values.password === values.password_confirm;
}

const MISMATCH = {
  path: ["password_confirm"],
  message: PASSWORD_MISMATCH_MESSAGE,
  when: ({ value }: { value: unknown }) => {
    const pair = value as Partial<PasswordPair> | undefined;
    return typeof pair?.password === "string" && typeof pair.password_confirm === "string";
  },
};

const rolesField = z.array(z.string()).min(1, NO_ROLE_MESSAGE);

export const createUserSchema = z
  .object({
    username: z.string().trim().regex(USERNAME_PATTERN, BAD_USERNAME_MESSAGE),
    ...passwordFields,
    roles: rolesField,
  })
  .refine(passwordsMatch, MISMATCH);

export const passwordSchema = z.object(passwordFields).refine(passwordsMatch, MISMATCH);

export const userEditSchema = z.object({ roles: rolesField, active: z.boolean() });

export type CreateUserFormInput = z.input<typeof createUserSchema>;
export type CreateUserFormValues = z.output<typeof createUserSchema>;
export type PasswordFormValues = z.output<typeof passwordSchema>;
export type UserEditFormValues = z.output<typeof userEditSchema>;

export const EMPTY_CREATE_VALUES: CreateUserFormInput = { username: "", password: "", password_confirm: "", roles: [] };
export const EMPTY_PASSWORD_VALUES: PasswordFormValues = { password: "", password_confirm: "" };

/** The PATCH body: only what differs from the stored user. */
export function userChanges(user: ManagedUser, values: UserEditFormValues): UserChanges {
  const changes: UserChanges = {};
  const same = values.roles.length === user.roles.length && values.roles.every((role) => user.roles.includes(role));
  if (!same) changes.roles = [...values.roles].sort();
  if (values.active !== user.active) changes.active = values.active;
  return changes;
}

/** "Producción, Punto de venta": the labels of a user's roles, sorted, never an internal name. */
export function roleLabelsText(roles: readonly string[], labels: ReadonlyMap<string, string>): string {
  const names = roles.flatMap((role) => labels.get(role) ?? []);
  return names.length ? names.sort((a, b) => a.localeCompare(b, "es")).join(", ") : "Sin roles";
}

export type UserFilters = { q: string; role: string; active: "true" | "false" | null };

/** The users the filters keep: the username contains q (any case), has the role, and is (in)active. */
export function filterUsers(users: readonly ManagedUser[], { q, role, active }: UserFilters): ManagedUser[] {
  const needle = q.trim().toLowerCase();
  return users.filter(
    (user) =>
      (!needle || user.username.toLowerCase().includes(needle)) &&
      (!role || user.roles.includes(role)) &&
      (active === null || String(user.active) === active),
  );
}

export type UserFormField = "username" | "password" | "password_confirm" | "roles" | "active";

// The field each 409 of /api/users belongs to.
const FIELD_OF_CONFLICT: Record<string, UserFormField> = {
  username_exists: "username",
  cannot_remove_own_admin: "roles",
  last_active_admin: "roles",
  cannot_deactivate_self: "active",
};

export type PlacedError = { fields: Partial<Record<UserFormField, string>>; banner: string | null };

/**
 * Where an API error shows in a form that has `formFields`: each 400
 * invalid_fields message and each known 409 under its field, anything else
 * (or a field this form lacks) as one banner.
 */
export function placeApiError(error: ApiError, formFields: readonly UserFormField[]): PlacedError {
  const has = (field: string): field is UserFormField => (formFields as readonly string[]).includes(field);
  if (error.code === "invalid_fields" && error.fields) {
    const entries = Object.entries(error.fields);
    if (entries.every(([field]) => has(field))) return { fields: Object.fromEntries(entries), banner: null };
  }
  const field = FIELD_OF_CONFLICT[error.code];
  if (error.status === 409 && field && has(field)) return { fields: { [field]: error.message }, banner: null };
  return { fields: {}, banner: error.message };
}
