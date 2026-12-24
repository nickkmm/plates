import { useMutation, useQueryClient } from "@tanstack/react-query";
import { portalKeys } from "@/features/portal/api/portal-keys";
import { isGone, isNotEditable, type OpenPedido, type PedidoLine, type PedidoLineBody } from "@/features/portal/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";

export type PedidoTarget = number | "open";

type UpdateVariables = { lineId: number; body: PedidoLineBody };

export function useLineMutation<Result, Variables>(target: PedidoTarget, mutationFn: (variables: Variables) => Promise<Result>) {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: target === "open" ? portalKeys.openPedido() : portalKeys.sentPedido(target),
    });
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSuccess: refresh,
    onError: (error) => {
      if (isNotEditable(error) || isGone(error)) void refresh();
    },
  });
}

export function useAddLine(target: PedidoTarget) {
  return useLineMutation<PedidoLine, PedidoLineBody>(target, async (body) =>
    unwrap(
      target === "open"
        ? await api.POST("/api/portal/pedidos/open/lines", { body })
        : await api.POST("/api/portal/pedidos/{pedido_id}/lines", { params: { path: { pedido_id: target } }, body }),
    ),
  );
}

export function useUpdateLine(target: PedidoTarget) {
  return useLineMutation<PedidoLine, UpdateVariables>(target, async ({ lineId, body }) =>
    unwrap(
      target === "open"
        ? await api.PATCH("/api/portal/pedidos/open/lines/{line_id}", { params: { path: { line_id: lineId } }, body })
        : await api.PATCH("/api/portal/pedidos/{pedido_id}/lines/{line_id}", {
            params: { path: { pedido_id: target, line_id: lineId } },
            body,
          }),
    ),
  );
}

export function useDeleteLine(target: PedidoTarget) {
  return useLineMutation<void, number>(target, async (lineId) => {
    unwrap(
      target === "open"
        ? await api.DELETE("/api/portal/pedidos/open/lines/{line_id}", { params: { path: { line_id: lineId } } })
        : await api.DELETE("/api/portal/pedidos/{pedido_id}/lines/{line_id}", {
            params: { path: { pedido_id: target, line_id: lineId } },
          }),
    );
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
