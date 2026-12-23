import type { Dashboard, Kpis } from "@/features/dashboard/schemas";

// Who may see each block and KPI: any one of its permissions. It mirrors
// app/dashboard/service.py, which is what decides; here it only says which
// skeletons and errors to show before there is an answer.
const BLOCK_PERMISSIONS: Record<Exclude<keyof Dashboard, "kpis">, readonly string[]> = {
  production: ["production.view"],
  attention: ["production.view", "declarations.review", "customer_pedidos.review", "duplicates.review", "inventory.manage"],
  activity: ["records.view", "production.view", "declarations.review", "customer_pedidos.review", "pricing.manage"],
  plates_by_day: ["records.view"],
  blanks: ["inventory.manage"],
};

const KPI_PERMISSIONS: Record<keyof Kpis, readonly string[]> = {
  orders_today: ["records.view", "production.view"],
  plates_to_deliver: ["records.view", "production.view"],
  overdue_deliveries: ["production.view"],
  cash_today: ["cash_summary.view"],
};

export type VisibleBlocks = Record<Exclude<keyof Dashboard, "kpis">, boolean> & {
  /** How many KPI tiles the user sees. */
  kpis: number;
};

export function visibleBlocks(permissions: ReadonlySet<string>): VisibleBlocks {
  const opens = (codes: readonly string[]) => codes.some((code) => permissions.has(code));
  return {
    production: opens(BLOCK_PERMISSIONS.production),
    attention: opens(BLOCK_PERMISSIONS.attention),
    activity: opens(BLOCK_PERMISSIONS.activity),
    plates_by_day: opens(BLOCK_PERMISSIONS.plates_by_day),
    blanks: opens(BLOCK_PERMISSIONS.blanks),
    kpis: Object.values(KPI_PERMISSIONS).filter(opens).length,
  };
}

/** True when the dashboard has something for the user, so it is worth asking for. */
export function hasDashboard(blocks: VisibleBlocks): boolean {
  return Object.values(blocks).some(Boolean);
}
