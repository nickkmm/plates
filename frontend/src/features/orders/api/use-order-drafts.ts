import { useMutation } from "@tanstack/react-query";
import type { ApiOrderDraft } from "@/features/orders/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";

// POST /api/order-drafts with a pedido file, as multipart/form-data (the
// browser sets its boundary). Nothing is saved: the answer fills the form.
export function useDraftFromFile() {
  return useMutation<ApiOrderDraft, Error, File>({
    mutationFn: async (file) =>
      unwrap(
        await api.POST("/api/order-drafts", {
          body: { file: "" },
          bodySerializer: () => {
            const form = new FormData();
            form.append("file", file, file.name);
            return form;
          },
        }),
      ),
  });
}

// POST /api/order-drafts with an approved declaration. A 409
// declaration_unusable carries the order that attended it in `details`.
export function useDraftFromDeclaration() {
  return useMutation<ApiOrderDraft, Error, number>({
    mutationFn: async (declarationId) =>
      unwrap(await api.POST("/api/order-drafts", { body: { declaration_id: declarationId, customer_pedido_id: null } })),
  });
}
