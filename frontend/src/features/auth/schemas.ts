import { z } from "zod";

// The username is trimmed like the API does; the password is sent as typed.
export const loginSchema = z.object({
  username: z.string().trim().min(1, "Escribe tu usuario."),
  password: z.string().min(1, "Escribe tu contraseña."),
});

export type LoginValues = z.infer<typeof loginSchema>;
