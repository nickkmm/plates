import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";
import type { LoginValues } from "@/features/auth/schemas";

type LoginResponse = components["schemas"]["LoginResponse"];

// POST /api/auth/login sets both token cookies; a failure throws the ApiError.
export function useLogin() {
  return useMutation<LoginResponse, Error, LoginValues>({
    mutationFn: async (body) => unwrap(await api.POST("/api/auth/login", { body })),
  });
}
