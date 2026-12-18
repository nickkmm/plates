import { useMutation } from "@tanstack/react-query";
import type { PlateLookup } from "@/features/orders/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";

// POST /api/plate-lookups with a pedido file, as multipart/form-data: each
// plate of the file with the orders that hold it, in document order. A
// consult: nothing is saved, so no query is invalidated.
export function usePlateLookup() {
  return useMutation<PlateLookup[], Error, File>({
    mutationFn: async (file) =>
      unwrap(
        await api.POST("/api/plate-lookups", {
          body: { file: "" },
          bodySerializer: () => {
            const form = new FormData();
            form.append("file", file, file.name);
            return form;
          },
        }),
      ).items,
  });
}
