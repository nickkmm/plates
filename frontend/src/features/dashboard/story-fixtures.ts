import type { Dashboard } from "@/features/dashboard/schemas";

/** "Now" in the stories: Thursday 26 November, 10:30 in Bogota. */
export const NOW = new Date("2026-11-26T15:30:00Z");

const COUNTS = [23, 31, 18, 0, 12, 27, 35, 41, 22, 9, 0, 16, 28, 19];

/** What the API sends an admin on that day. */
export const DASHBOARD = {
  kpis: {
    orders_today: { count: 14, difference: 3 },
    plates_to_deliver: { plates: 32, orders: 7 },
    overdue_deliveries: { count: 2 },
    cash_today: { total: 1840000, orders: 14 },
  },
  production: { pending: 5, in_progress: 8, ready: 3, delivered_today: 11 },
  plates_by_day: COUNTS.map((count, index) => ({ date: `2026-11-${13 + index}`, count })),
  attention: [
    { kind: "overdue_deliveries", count: 2, href: "/production?overdue=true", category: null, available: null },
    { kind: "declarations_to_review", count: 1, href: "/declarations", category: null, available: null },
    { kind: "customer_pedidos_to_attend", count: 3, href: "/customer-pedidos", category: null, available: null },
    { kind: "possible_duplicates", count: 4, href: "/orders/duplicates", category: null, available: null },
    { kind: "low_blanks", count: null, href: "/inventory", category: "PÚBLICO", available: 18 },
  ],
  blanks: [
    { category: "CARRO PARTICULAR", available: 412, threshold: 50 },
    { category: "MOTO PARTICULAR", available: 50, threshold: 50 },
    { category: "PÚBLICO", available: 18, threshold: 50 },
    { category: "REMOLQUE", available: -4, threshold: 50 },
  ],
  activity: [
    { actor: "ana", text: "guardó el pedido 4127", at: "2026-11-26T15:29:40Z", href: "/orders?order=41" },
    { actor: "jose.ramirez", text: "pasó el pedido 4127 a Lista para entregar", at: "2026-11-26T15:25:00Z", href: "/production?order=41" },
    { actor: null, text: "Declaración #12 recibida", at: "2026-11-26T12:10:00Z", href: "/declarations?declaration=12" },
    { actor: null, text: "Pedido de cliente P-000007 recibido", at: "2026-11-26T12:05:00Z", href: "/customer-pedidos?pedido=7" },
    { actor: "ana", text: "cambió el precio de MOTO PARTICULAR", at: "2026-11-25T20:00:00Z", href: "/prices" },
    { actor: null, text: "Pedido 4100 pasó a En realización", at: "2026-11-20T20:00:00Z", href: "/production?order=40" },
  ],
} satisfies Dashboard;
