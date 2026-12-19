import { z } from "zod";
import { PASSWORD_MIN_LENGTH, PASSWORD_MISMATCH_MESSAGE, SHORT_PASSWORD_MESSAGE } from "@/features/users";
import type { ApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

export type PasswordChange = components["schemas"]["PasswordChange"];

// The rules of app/auth/service.py (PASSWORD_MIN_LENGTH, MSG_SHORT_PASSWORD).
// PUT /api/auth/me/password checks no confirmation: the match is checked here only.
export const passwordChangeSchema = z
  .object({
    current_password: z.string().min(1, "Escribe tu contraseña actual."),
    new_password: z.string().min(PASSWORD_MIN_LENGTH, SHORT_PASSWORD_MESSAGE),
    new_password_confirm: z.string().min(1, "Repite la nueva contraseña."),
  })
  .refine(
    (values) => values.new_password.length < PASSWORD_MIN_LENGTH || values.new_password === values.new_password_confirm,
    {
      path: ["new_password_confirm"],
      message: PASSWORD_MISMATCH_MESSAGE,
      // Runs even when another field is invalid, so a submit shows every message.
      when: ({ value }) => {
        const pair = value as { new_password?: unknown; new_password_confirm?: unknown } | undefined;
        return typeof pair?.new_password === "string" && typeof pair.new_password_confirm === "string";
      },
    },
  );

export type PasswordChangeValues = z.output<typeof passwordChangeSchema>;
export type PasswordChangeField = keyof PasswordChangeValues;

export const EMPTY_PASSWORD_CHANGE: PasswordChangeValues = { current_password: "", new_password: "", new_password_confirm: "" };

/** The request body: the confirmation stays on the client. */
export function toPasswordChange({ current_password, new_password }: PasswordChangeValues): PasswordChange {
  return { current_password, new_password };
}

const API_FIELDS: readonly string[] = ["current_password", "new_password"];

/** A 400 invalid_fields of only this form's fields goes under them; anything else is one banner. */
export function placePasswordChangeError(error: ApiError): {
  fields: Partial<Record<PasswordChangeField, string>>;
  banner: string | null;
} {
  if (error.code === "invalid_fields" && error.fields) {
    const entries = Object.entries(error.fields);
    if (entries.length > 0 && entries.every(([field]) => API_FIELDS.includes(field))) {
      return { fields: Object.fromEntries(entries), banner: null };
    }
  }
  return { fields: {}, banner: error.message };
}
