import { z } from "zod";
import { PASSWORD_MIN_LENGTH, PASSWORD_MISMATCH_MESSAGE, SHORT_PASSWORD_MESSAGE } from "@/features/users";
import type { ApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import { requiredEmail } from "@/lib/email";

export type PasswordChange = components["schemas"]["PasswordChange"];

const newPasswordFields = {
  new_password: z.string().min(PASSWORD_MIN_LENGTH, SHORT_PASSWORD_MESSAGE),
  new_password_confirm: z.string().min(1, "Repite la nueva contraseña."),
};

function passwordsMatch(values: { new_password: string; new_password_confirm: string }): boolean {
  return values.new_password.length < PASSWORD_MIN_LENGTH || values.new_password === values.new_password_confirm;
}

const mismatchEvenWithOtherErrors = {
  path: ["new_password_confirm"],
  message: PASSWORD_MISMATCH_MESSAGE,
  when: ({ value }: { value: unknown }) => {
    const pair = value as { new_password?: unknown; new_password_confirm?: unknown } | undefined;
    return typeof pair?.new_password === "string" && typeof pair.new_password_confirm === "string";
  },
};

export const passwordChangeSchema = z
  .object({ current_password: z.string().min(1, "Escribe tu contraseña actual."), ...newPasswordFields })
  .refine(passwordsMatch, mismatchEvenWithOtherErrors);

export const linkPasswordSchema = z.object(newPasswordFields).refine(passwordsMatch, mismatchEvenWithOtherErrors);

export type LinkPasswordValues = z.output<typeof linkPasswordSchema>;

export const passwordResetSchema = z.object({ email: requiredEmail });

export type PasswordResetValues = z.output<typeof passwordResetSchema>;

const TOO_MANY_REQUESTS_MESSAGE = "Hay muchos intentos seguidos desde esta conexión. Espera un minuto e inténtalo de nuevo.";

export function publicFormMessage(error: ApiError): string {
  if (error.status === 429) return TOO_MANY_REQUESTS_MESSAGE;
  return Object.values(error.fields ?? {})[0] ?? error.message;
}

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
