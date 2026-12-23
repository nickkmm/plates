import {
  BoxesIcon,
  CalculatorIcon,
  CopyCheckIcon,
  FileSignatureIcon,
  HouseIcon,
  InboxIcon,
  type LucideIcon,
  ReceiptTextIcon,
  ShoppingCartIcon,
  SquareKanbanIcon,
  TagsIcon,
  UserCogIcon,
  UsersIcon,
} from "lucide-react";

// The shell's only navigation config: the sidebar, the palette's "Ir a" group,
// the first screen after Inicio and every AppLink read it. Every entry is a
// Next screen, opened through next/link.
export type NavEntry = {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  /** What the entry's count counts ("por revisar"), for entries that show one. */
  countLabel?: string;
};

export type NavItem = NavEntry & { permission: string };

export type NavGroup = { id: string; label: string; items: readonly NavItem[] };

// The home screen: above the groups, with no permission of its own. Whoever can
// open at least one entry below sees it.
export const HOME_ITEM: NavEntry = { id: "home", label: "Inicio", href: "/", icon: HouseIcon };

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    id: "sales",
    label: "Ventas",
    items: [
      { id: "pos", label: "Punto de venta", href: "/orders/new", permission: "orders.capture", icon: ShoppingCartIcon },
      { id: "records", label: "Pedidos", href: "/orders", permission: "records.view", icon: ReceiptTextIcon },
      { id: "customer-pedidos", label: "Pedidos de clientes", href: "/customer-pedidos", permission: "customer_pedidos.review", icon: InboxIcon, countLabel: "por atender" },
      { id: "review", label: "Revisión", href: "/orders/duplicates", permission: "duplicates.review", icon: CopyCheckIcon },
      { id: "customers", label: "Clientes", href: "/customers", permission: "customers.manage", icon: UsersIcon },
    ],
  },
  {
    id: "production",
    label: "Producción",
    items: [
      { id: "production", label: "Tablero", href: "/production", permission: "production.view", icon: SquareKanbanIcon },
      { id: "inventory", label: "Inventario", href: "/inventory", permission: "inventory.manage", icon: BoxesIcon },
    ],
  },
  {
    id: "declarations",
    label: "Declaraciones",
    items: [
      { id: "declarations", label: "Declaraciones", href: "/declarations", permission: "declarations.review", icon: FileSignatureIcon, countLabel: "por revisar" },
    ],
  },
  {
    id: "admin",
    label: "Administración",
    items: [
      { id: "prices", label: "Precios", href: "/prices", permission: "pricing.manage", icon: TagsIcon },
      { id: "cash-summary", label: "Cuadre de caja", href: "/cash-summary", permission: "cash_summary.view", icon: CalculatorIcon },
      { id: "users", label: "Usuarios", href: "/users", permission: "users.manage", icon: UserCogIcon },
    ],
  },
];

// The first screen after Inicio: the first entry the user may open, in this
// order, linked from Inicio when it has no block for them. This list is the
// one source of the landing order.
export const LANDING_ORDER: readonly string[] = [
  "pos",
  "cash-summary",
  "declarations",
  "customer-pedidos",
  "production",
  "review",
  "inventory",
  "prices",
  "customers",
  "users",
  "records",
];

const NAV_ITEMS: readonly NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

/** The groups with only the entries the user may open; empty groups are dropped. */
export function visibleNavGroups(permissions: ReadonlySet<string>): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => permissions.has(item.permission)),
  })).filter((group) => group.items.length > 0);
}

/** The first entry the user may open in LANDING_ORDER, or null with none. */
export function landingItem(permissions: ReadonlySet<string>): NavItem | null {
  for (const id of LANDING_ORDER) {
    const item = NAV_ITEMS.find((entry) => entry.id === id);
    if (item && permissions.has(item.permission)) return item;
  }
  return null;
}

/** True when the entry's href is the pathname or a prefix of it at a "/"; "/" only matches itself. */
function isActiveHref(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The entry a pathname belongs to, or null. When several match, it is the one
 * with the longest href: /orders/duplicates is Revisión, not Pedidos.
 */
export function activeNavEntry(
  pathname: string | null,
  entries: readonly NavEntry[] = [HOME_ITEM, ...NAV_ITEMS],
): NavEntry | null {
  if (!pathname) return null;
  return entries
    .filter((entry) => isActiveHref(entry.href, pathname))
    .reduce<NavEntry | null>((best, entry) => (best && best.href.length >= entry.href.length ? best : entry), null);
}

/**
 * True when an href (its query or hash included) must be a full page load: it
 * is under no entry, so it may not be a Next screen (an /api download).
 */
export function isFullPageHref(href: string): boolean {
  const pathname = href.split(/[?#]/)[0];
  return activeNavEntry(pathname) === null;
}
