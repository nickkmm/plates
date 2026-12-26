import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

export function useRequestPasswordReset() {
  return useMutation<void, ApiError, { email: string }>({
    mutationFn: async (body) => {
      unwrap(await api.POST("/api/auth/password-reset", { body }));
    },
  });
}
