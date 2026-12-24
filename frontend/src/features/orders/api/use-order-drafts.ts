import { useMutation } from "@tanstack/react-query";
import { type DraftLink, linkIds } from "@/features/orders/draft-links";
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

export function useDraftFromLink() {
  return useMutation<ApiOrderDraft, Error, DraftLink>({
    mutationFn: async (link) => unwrap(await api.POST("/api/order-drafts", { body: linkIds(link) })),
  });
}
