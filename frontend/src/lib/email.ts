import { z } from "zod";

export const EMAIL_INVALID_MESSAGE = "Escribe un correo válido, como nombre@empresa.com.";

export function isEmail(value: string): boolean {
  return z.email().safeParse(value).success;
}

export const requiredEmail = z.string().trim().refine(isEmail, EMAIL_INVALID_MESSAGE);
