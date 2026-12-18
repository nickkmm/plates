import {
  BoxesIcon,
  CalculatorIcon,
  CopyCheckIcon,
  FileSignatureIcon,
  HouseIcon,
  type LucideIcon,
  ReceiptTextIcon,
  ShoppingCartIcon,
  SquareKanbanIcon,
  TagsIcon,
  UserCogIcon,
  UsersIcon,
} from "lucide-react";

// The shell's only navigation config: the sidebar, the palette's "Ir a" group,
// the first screen after Inicio and every AppLink read it. While legacy is
// true, href is today's Flask URL and the entry is a plain <a> (a full page
// load), never next/link; a screen task flips its own entry when the screen
// moves to Next.
export type NavEntry = {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  legacy: boolean;
  /** What the entry's count counts ("por revisar"), for entries that show one. */
  countLabel?: string;
};

export type NavItem = NavEntry & { permission: string };

export type NavGroup = { id: string; label: string; items: readonly NavItem[] };

// The home screen: above the groups, with no permission of its own. Whoever can
// open at least one entry below sees it.
export const HOME_ITEM: NavEntry = { id: "home", label: "Inicio", href: "/", icon: HouseIcon, legacy: false };

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    id: "sales",
    label: "Ventas",
    items: [
      { id: "pos", label: "Punto de venta", href: "/orders/new", permission: "orders.capture", icon: ShoppingCartIcon, legacy: false },
      { id: "records", label: "Pedidos", href: "/orders", permission: "records.view", icon: ReceiptTextIcon, legacy: false },
      { id: "review", label: "Revisión", href: "/review", permission: "duplicates.review", icon: CopyCheckIcon, legacy: true },
      { id: "customers", label: "Clientes", href: "/customers", permission: "customers.manage", icon: UsersIcon, legacy: false },
    ],
  },
  {
    id: "production",
    label: "Producción",
    items: [
      { id: "production", label: "Tablero", href: "/production", permission: "production.view", icon: SquareKanbanIcon, legacy: false },
      { id: "inventory", label: "Inventario", href: "/inventory", permission: "inventory.manage", icon: BoxesIcon, legacy: false },
    ],
  },
  {
    id: "declarations",
    label: "Declaraciones",
    items: [
      { id: "declarations", label: "Declaraciones", href: "/declarations", permission: "declarations.review", icon: FileSignatureIcon, legacy: false, countLabel: "por revisar" },
    ],
  },
  {
    id: "admin",
    label: "Administración",
    items: [
      { id: "prices", label: "Precios", href: "/prices", permission: "pricing.manage", icon: TagsIcon, legacy: false },
      { id: "cash-summary", label: "Cuadre de caja", href: "/cash-summary", permission: "cash_summary.view", icon: CalculatorIcon, legacy: false },
      { id: "users", label: "Usuarios", href: "/users", permission: "users.manage", icon: UserCogIcon, legacy: false },
    ],
  },
];

// The first screen after Inicio: the first entry the user may open, in this
// order, linked from Inicio when it has no block for them. It mirrors NAV_ITEMS
// in app/web/navigation.py (landing_url()); keep both equal.
export const LANDING_ORDER: readonly string[] = [
  "pos",
  "cash-summary",
  "declarations",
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
export function isActiveHref(href: string, pathname: string | null): boolean {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The href of the one entry that is active on the pathname: the longest that
 * matches, so /orders/new lights up Punto de venta and not Pedidos (/orders).
 */
export function activeHref(pathname: string | null): string | null {
  const matching = [HOME_ITEM, ...NAV_ITEMS].filter((entry) => isActiveHref(entry.href, pathname));
  return matching.reduce<string | null>((longest, entry) => (entry.href.length > (longest?.length ?? -1) ? entry.href : longest), null);
}

/**
 * True when an href (its query or hash included) must be a full page load: it
 * is under a legacy entry, or under none, so Next may not serve it.
 */
export function isLegacyHref(href: string): boolean {
  const pathname = href.split(/[?#]/)[0];
  const item = [HOME_ITEM, ...NAV_ITEMS].find((entry) => isActiveHref(entry.href, pathname));
  return item?.legacy ?? true;
}
