import { z } from "zod";

// The username is trimmed like the API does; the password is sent as typed.
export const loginSchema = z.object({
  username: z.string().trim().min(1, "Escribe tu usuario o tu correo."),
  password: z.string().min(1, "Escribe tu contraseña."),
});

// The banner for a refused sign-in: the API's "Usuario o contraseña
// incorrectos." plus what to do next (docs/FRONTEND.md, writing rule 6).
export const WRONG_CREDENTIALS_MESSAGE = "Usuario o contraseña incorrectos. Revísalos e inténtalo de nuevo.";

export type LoginValues = z.infer<typeof loginSchema>;
