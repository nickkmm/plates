import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

type LinkPasswordSet = components["schemas"]["LinkPasswordSet"];

export function useSetLinkPassword() {
  return useMutation<void, ApiError, LinkPasswordSet>({
    mutationFn: async (body) => {
      unwrap(await api.POST("/api/auth/password", { body }));
    },
    gcTime: 0,
  });
}
