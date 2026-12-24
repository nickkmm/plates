import { type PedidoTarget, useLineMutation } from "@/features/portal/api/use-line-mutations";
import type { PedidoLine } from "@/features/portal/schemas";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { CardSide } from "@/lib/card-photos";

type PhotoOfLine = { lineId: number; side: CardSide };

function photoBody(file: File) {
  return {
    body: { file: "" },
    bodySerializer: () => {
      const form = new FormData();
      form.append("file", file, file.name);
      return form;
    },
  };
}

export function useUploadLinePhoto(target: PedidoTarget) {
  return useLineMutation<PedidoLine, PhotoOfLine & { file: File }>(target, async ({ lineId, side, file }) =>
    unwrap(
      target === "open"
        ? await api.PUT("/api/portal/pedidos/open/lines/{line_id}/photos/{side}", {
            params: { path: { line_id: lineId, side } },
            ...photoBody(file),
          })
        : await api.PUT("/api/portal/pedidos/{pedido_id}/lines/{line_id}/photos/{side}", {
            params: { path: { pedido_id: target, line_id: lineId, side } },
            ...photoBody(file),
          }),
    ),
  );
}

export function useDeleteLinePhoto(target: PedidoTarget) {
  return useLineMutation<void, PhotoOfLine>(target, async ({ lineId, side }) => {
    unwrap(
      target === "open"
        ? await api.DELETE("/api/portal/pedidos/open/lines/{line_id}/photos/{side}", {
            params: { path: { line_id: lineId, side } },
          })
        : await api.DELETE("/api/portal/pedidos/{pedido_id}/lines/{line_id}/photos/{side}", {
            params: { path: { pedido_id: target, line_id: lineId, side } },
          }),
    );
  });
}
