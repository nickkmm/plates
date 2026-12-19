import { useMutation } from "@tanstack/react-query";
import type { PasswordChange } from "@/features/account/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

type LoginResponse = components["schemas"]["LoginResponse"];

// PUT /api/auth/me/password: the answer sets new token cookies, without the
// must-change flag. A 400 invalid_fields names current_password or new_password.
export function useChangePassword() {
  return useMutation<LoginResponse, ApiError, PasswordChange>({
    mutationFn: async (body) => unwrap(await api.PUT("/api/auth/me/password", { body })),
  });
}
