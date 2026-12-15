import type { QueryClient } from "@tanstack/react-query";
import { declarationKeys } from "@/features/declarations/api/declaration-keys";
import type { Declaration } from "@/features/declarations/schemas";
import { api } from "@/lib/api/client";
import { type ApiError, unwrap } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

export type DeclarationUpdate =
  | components["schemas"]["DeclarationApprove"]
  | components["schemas"]["DeclarationReject"]
  | components["schemas"]["DeclarationNotarized"];

// PATCH /api/declarations/{id}: approve, reject or the notarized mark. The
// answer is the updated declaration.
export async function patchDeclaration(id: number, body: DeclarationUpdate): Promise<Declaration> {
  return unwrap(
    await api.PATCH("/api/declarations/{declaration_id}", { params: { path: { declaration_id: id } }, body }),
  );
}

/** The answer goes into the detail; every list (rows and counts) is refetched. */
export function storeUpdated(queryClient: QueryClient, declaration: Declaration) {
  queryClient.setQueryData(declarationKeys.detail(declaration.id), declaration);
  void queryClient.invalidateQueries({ queryKey: declarationKeys.lists() });
}

/** A 409 means the declaration changed meanwhile: refetch it and the lists. */
export function refetchOnConflict(queryClient: QueryClient, id: number, error: ApiError) {
  if (error.status !== 409) return;
  void queryClient.invalidateQueries({ queryKey: declarationKeys.detail(id) });
  void queryClient.invalidateQueries({ queryKey: declarationKeys.lists() });
}
