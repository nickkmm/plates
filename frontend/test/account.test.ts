import { describe, expect, it } from "vitest";
import { passwordChangeSchema, placePasswordChangeError, toPasswordChange } from "@/features/account";
import { ApiError } from "@/lib/api/errors";
import { homePath } from "@/lib/auth";

const VALID = { current_password: "vieja", new_password: "nuevaclave123", new_password_confirm: "nuevaclave123" };

function messages(values: Partial<typeof VALID>) {
  const result = passwordChangeSchema.safeParse({ ...VALID, ...values });
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]));
}

describe("homePath", () => {
  const customer = { id: 7, name: "TRANSPORTES DEL VALLE" };

  it("sends a pending password change to /account/password first", () => {
    expect(homePath({ mustChangePassword: true, customer: null })).toBe("/account/password");
    expect(homePath({ mustChangePassword: true, customer })).toBe("/account/password");
  });

  it("sends a portal user to /portal and staff to /", () => {
    expect(homePath({ mustChangePassword: false, customer })).toBe("/portal");
    expect(homePath({ mustChangePassword: false, customer: null })).toBe("/");
  });
});

describe("password change schema", () => {
  it("accepts a filled, long enough and matching change", () => {
    expect(messages({})).toEqual({});
  });

  it("requires every field", () => {
    expect(messages({ current_password: "", new_password: "", new_password_confirm: "" })).toEqual({
      current_password: "Escribe tu contraseña actual.",
      new_password: "La contraseña debe tener al menos 10 caracteres.",
      new_password_confirm: "Repite la nueva contraseña.",
    });
  });

  it("refuses a short new password with the API's message", () => {
    expect(messages({ new_password: "123456789", new_password_confirm: "123456789" })).toEqual({
      new_password: "La contraseña debe tener al menos 10 caracteres.",
    });
  });

  it("refuses a confirmation that doesn't match", () => {
    expect(messages({ new_password_confirm: "otraclave123" })).toEqual({
      new_password_confirm: "Las contraseñas no coinciden.",
    });
  });

  it("sends only the current and the new password", () => {
    expect(toPasswordChange(VALID)).toEqual({ current_password: "vieja", new_password: "nuevaclave123" });
  });

  it("places the API's field errors under their fields and the rest in the banner", () => {
    const wrong = new ApiError(400, "invalid_fields", "Revisa.", { current_password: "La contraseña actual no es correcta." });
    expect(placePasswordChangeError(wrong)).toEqual({
      fields: { current_password: "La contraseña actual no es correcta." },
      banner: null,
    });
    expect(placePasswordChangeError(new ApiError(500, "internal_error", "Algo salió mal."))).toEqual({
      fields: {},
      banner: "Algo salió mal.",
    });
  });
});
