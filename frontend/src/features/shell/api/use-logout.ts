import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";

// POST /api/auth/logout revokes the refresh token and clears both cookies (204).
export function useLogout() {
  return useMutation<void, Error, void>({
    mutationFn: async () => {
      unwrap(await api.POST("/api/auth/logout"));
    },
  });
}
