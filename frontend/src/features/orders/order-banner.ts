import type { AttendedOrder } from "@/features/orders/schemas";

/** The one message at the top of the form. */
export type OrderBanner =
  /** A message no field owns; `retry` offers Reintentar (a declaration that couldn't be read). */
  | { kind: "error"; message: string; retry?: boolean }
  /** The draft was filled from a file or a declaration; `notices` are the ones no field shows. */
  | { kind: "loaded"; declarationId: number | null; notices: string[] }
  /** The declaration can't be used; `unlinked` when a save refused it and the draft lost the link. */
  | { kind: "declaration_refused"; message: string; attendedOrder: AttendedOrder | null; unlinked: boolean };

export const DECLARATION_NOT_FOUND = "No encontramos esa declaración. Búscala en la lista de declaraciones e intenta de nuevo.";
