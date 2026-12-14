import { describe, expect, it } from "vitest";
import {
  BAD_USERNAME_MESSAGE,
  type ManagedUser,
  NO_ROLE_MESSAGE,
  PASSWORD_MISMATCH_MESSAGE,
  SHORT_PASSWORD_MESSAGE,
  createUserSchema,
  filterUsers,
  passwordSchema,
  placeApiError,
  roleLabelsText,
  userChanges,
} from "@/features/users";
import { ApiError } from "@/lib/api/errors";

const VALID = { username: "cajero.nuevo", password: "nuevaclave123", password_confirm: "nuevaclave123", roles: ["point_of_sale"] };

function messages(values: Record<string, unknown>) {
  const result = createUserSchema.safeParse({ ...VALID, ...values });
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]));
}

describe("create user schema", () => {
  it("has the messages of app/auth/service.py", () => {
    expect(BAD_USERNAME_MESSAGE).toBe(
      "El usuario debe tener entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo.",
    );
    expect(SHORT_PASSWORD_MESSAGE).toBe("La contraseña debe tener al menos 10 caracteres.");
    expect(PASSWORD_MISMATCH_MESSAGE).toBe("Las contraseñas no coinciden.");
    expect(NO_ROLE_MESSAGE).toBe("Elige al menos un rol.");
  });

  it("trims the username before checking it", () => {
    expect(createUserSchema.parse({ ...VALID, username: "  cajero.nuevo " }).username).toBe("cajero.nuevo");
  });

  it.each(["ab", "con espacio", "ñandú", "x".repeat(51)])("refuses the username %j", (username) => {
    expect(messages({ username })).toEqual({ username: BAD_USERNAME_MESSAGE });
  });

  it.each(["abc", "a.b-c_1", "x".repeat(50)])("accepts the username %j", (username) => {
    expect(messages({ username })).toEqual({});
  });

  it("needs at least 10 characters of password, then a matching confirmation", () => {
    expect(messages({ password: "123456789", password_confirm: "otra" })).toEqual({ password: SHORT_PASSWORD_MESSAGE });
    expect(messages({ password_confirm: "otraclave123" })).toEqual({ password_confirm: PASSWORD_MISMATCH_MESSAGE });
  });

  it("needs a role", () => {
    expect(messages({ roles: [] })).toEqual({ roles: NO_ROLE_MESSAGE });
  });

  it("reports every bad field at once", () => {
    expect(messages({ username: "ab", password_confirm: "otraclave123", roles: [] })).toEqual({
      username: BAD_USERNAME_MESSAGE,
      password_confirm: PASSWORD_MISMATCH_MESSAGE,
      roles: NO_ROLE_MESSAGE,
    });
  });

  it("checks a password change the same way", () => {
    expect(passwordSchema.safeParse({ password: "nuevaclave123", password_confirm: "nuevaclave123" }).success).toBe(true);
    const short = passwordSchema.safeParse({ password: "corta", password_confirm: "corta" });
    expect(short.error?.issues.map((issue) => issue.message)).toEqual([SHORT_PASSWORD_MESSAGE]);
  });
});

const LABELS = new Map([
  ["admin", "Administrador"],
  ["point_of_sale", "Punto de venta"],
  ["production", "Producción"],
]);

describe("roleLabelsText", () => {
  it("gives the labels sorted, never an internal name", () => {
    expect(roleLabelsText(["production", "point_of_sale"], LABELS)).toBe("Producción, Punto de venta");
    expect(roleLabelsText(["admin", "production"], LABELS)).toBe("Administrador, Producción");
  });

  it("says Sin roles for none, and skips a role with no label", () => {
    expect(roleLabelsText([], LABELS)).toBe("Sin roles");
    expect(roleLabelsText(["custom_gone"], LABELS)).toBe("Sin roles");
  });
});

function user(id: number, username: string, roles: string[], active = true): ManagedUser {
  return { id, username, roles, active, created_at: null };
}

const USERS = [
  user(1, "admin", ["admin"]),
  user(2, "Cajero.Centro", ["point_of_sale"]),
  user(3, "produccion", ["production"]),
  user(4, "cajero.viejo", ["point_of_sale", "production"], false),
  user(5, "mixto", ["point_of_sale", "production"]),
];

function ids(filters: { q?: string; role?: string; active?: "true" | "false" | null }) {
  return filterUsers(USERS, { q: "", role: "", active: null, ...filters }).map((u) => u.id);
}

describe("filterUsers", () => {
  it("keeps everyone without filters, in order", () => {
    expect(ids({})).toEqual([1, 2, 3, 4, 5]);
  });

  it("searches the username in any case", () => {
    expect(ids({ q: " CAJERO " })).toEqual([2, 4]);
  });

  it("filters by role and by state", () => {
    expect(ids({ role: "production" })).toEqual([3, 4, 5]);
    expect(ids({ active: "false" })).toEqual([4]);
    expect(ids({ active: "true" })).toEqual([1, 2, 3, 5]);
  });

  it("combines q, role and active", () => {
    expect(ids({ role: "production", active: "true" })).toEqual([3, 5]);
    expect(ids({ q: "cajero", role: "production", active: "false" })).toEqual([4]);
    expect(ids({ q: "cajero", role: "admin" })).toEqual([]);
  });
});

describe("userChanges", () => {
  const stored = user(3, "produccion", ["point_of_sale", "production"]);

  it("is empty when nothing changed, whatever the order of the roles", () => {
    expect(userChanges(stored, { roles: ["production", "point_of_sale"], active: true })).toEqual({});
  });

  it("sends only the changed keys", () => {
    expect(userChanges(stored, { roles: ["production"], active: true })).toEqual({ roles: ["production"] });
    expect(userChanges(stored, { roles: stored.roles, active: false })).toEqual({ active: false });
  });
});

describe("placeApiError", () => {
  const CREATE = ["username", "password", "password_confirm", "roles"] as const;
  const EDIT = ["roles", "active"] as const;
  const PASSWORD = ["password", "password_confirm"] as const;

  it.each(["username", "password", "password_confirm", "roles"])("puts invalid_fields.%s under its field", (field) => {
    const error = new ApiError(400, "invalid_fields", "Revisa los campos.", { [field]: "Mensaje" });
    expect(placeApiError(error, CREATE)).toEqual({ fields: { [field]: "Mensaje" }, banner: null });
  });

  it("puts every invalid_fields message of a password change under its field", () => {
    const error = new ApiError(400, "invalid_fields", "Revisa.", { password: "Corta", password_confirm: "Distinta" });
    expect(placeApiError(error, PASSWORD)).toEqual({ fields: { password: "Corta", password_confirm: "Distinta" }, banner: null });
  });

  it.each([
    ["username_exists", CREATE, "username"],
    ["cannot_remove_own_admin", EDIT, "roles"],
    ["last_active_admin", EDIT, "roles"],
    ["cannot_deactivate_self", EDIT, "active"],
  ] as const)("puts 409 %s under %s", (code, form, field) => {
    expect(placeApiError(new ApiError(409, code, "Mensaje"), form)).toEqual({ fields: { [field]: "Mensaje" }, banner: null });
  });

  it.each([
    new ApiError(403, "forbidden", "Sin permiso."),
    new ApiError(404, "not_found", "No existe."),
    new ApiError(0, "network_error", "Sin conexión."),
    new ApiError(400, "invalid_body", "No pudimos leer los datos."),
    new ApiError(400, "invalid_fields", "Revisa.", { username: "Malo" }),
  ])("shows anything else as one banner (%s)", (error) => {
    expect(placeApiError(error, EDIT)).toEqual({ fields: {}, banner: error.message });
  });
});
