import type { DraftSource } from "@/features/orders/draft-schema";
import type { LinkKind } from "@/features/orders/draft-links";
import type { AttendedOrder } from "@/features/orders/schemas";

export type LoadedSource = Exclude<DraftSource, { kind: "none" }>;

export type OrderBanner =
  | { kind: "error"; message: string; retry?: boolean }
  | { kind: "loaded"; source: LoadedSource; notices: string[] }
  | { kind: "source_refused"; source: LinkKind; message: string; attendedOrder: AttendedOrder | null; unlinked: boolean };
