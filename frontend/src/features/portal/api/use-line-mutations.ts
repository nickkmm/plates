import { useMutation, useQueryClient } from "@tanstack/react-query";
import { portalKeys } from "@/features/portal/api/portal-keys";
import type { OpenPedido, PedidoLine, PedidoLineBody } from "@/features/portal/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

type UpdateVariables = { lineId: number; body: PedidoLineBody };

function useRefreshOpenPedido() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: portalKeys.openPedido() });
}

export function useAddLine() {
  const refresh = useRefreshOpenPedido();
  return useMutation<PedidoLine, ApiError, PedidoLineBody>({
    mutationFn: async (body) => unwrap(await api.POST("/api/portal/pedidos/open/lines", { body })),
    onSuccess: refresh,
  });
}

export function useUpdateLine() {
  const refresh = useRefreshOpenPedido();
  return useMutation<PedidoLine, ApiError, UpdateVariables>({
    mutationFn: async ({ lineId, body }) =>
      unwrap(
        await api.PATCH("/api/portal/pedidos/open/lines/{line_id}", { params: { path: { line_id: lineId } }, body }),
      ),
    onSuccess: refresh,
  });
}

export function useDeleteLine() {
  const refresh = useRefreshOpenPedido();
  return useMutation<void, ApiError, number>({
    mutationFn: async (lineId) => {
      await unwrap(
        await api.DELETE("/api/portal/pedidos/open/lines/{line_id}", { params: { path: { line_id: lineId } } }),
      );
    },
    onSuccess: refresh,
  });
}

export function useImportPedido() {
  const queryClient = useQueryClient();
  return useMutation<OpenPedido, ApiError, File>({
    mutationFn: async (file) =>
      unwrap(
        await api.POST("/api/portal/pedidos/open/import", {
          body: { file: "" },
          bodySerializer: () => {
            const form = new FormData();
            form.append("file", file, file.name);
            return form;
          },
        }),
      ),
    onSuccess: (pedido) => queryClient.setQueryData(portalKeys.openPedido(), pedido),
  });
}
