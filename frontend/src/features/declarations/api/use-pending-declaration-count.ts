import { useStageCount } from "@/features/declarations/api/use-declarations";
import { DEFAULT_FILTERS } from "@/features/declarations/schemas";
import { usePermission } from "@/lib/auth";

/**
 * The declarations waiting for review, for the sidebar: the default tab's
 * list under its own key, so the screen and the sidebar share one request.
 * Undefined while loading, on an error or without declarations.review (no
 * request is made then).
 */
export function usePendingDeclarationCount(): number | undefined {
  const allowed = usePermission("declarations.review");
  return useStageCount(DEFAULT_FILTERS, allowed).data;
}
