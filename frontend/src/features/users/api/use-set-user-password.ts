import { useMutation } from "@tanstack/react-query";
import type { PasswordSet } from "@/features/users/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

type PasswordVariables = { id: number; body: PasswordSet };

// PUT /api/users/{id}/password: 204 with no body. Nothing cached changes.
export function useSetUserPassword() {
  return useMutation<void, ApiError, PasswordVariables>({
    mutationFn: async ({ id, body }) => {
      unwrap(await api.PUT("/api/users/{user_id}/password", { params: { path: { user_id: id } }, body }));
    },
  });
}
