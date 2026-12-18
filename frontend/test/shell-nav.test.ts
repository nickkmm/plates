import { describe, expect, it } from "vitest";
import { activeNavEntry, HOME_ITEM, isLegacyHref, LANDING_ORDER, landingItem, NAV_GROUPS, visibleNavGroups } from "@/features/shell";

const ALL = new Set([
  "orders.capture",
  "records.view",
  "records.delete",
  "duplicates.review",
  "customers.manage",
  "production.view",
  "production.manage",
  "production.deliver",
  "inventory.manage",
  "declarations.review",
  "pricing.manage",
  "cash_summary.view",
  "users.manage",
]);
// The seeded production role (app/migrations/0015_roles_and_permissions.sql).
const PRODUCTION_ROLE = new Set(["records.view", "production.view", "production.manage", "production.deliver"]);

describe("nav config", () => {
  it("has Inicio on / apart from the groups", () => {
    expect([HOME_ITEM.label, HOME_ITEM.href, HOME_ITEM.legacy]).toEqual(["Inicio", "/", false]);
  });

  it("lists every entry with its URL, permission and legacy flag", () => {
    const entries = NAV_GROUPS.map((group) => [
      group.label,
      group.items.map((item) => [item.label, item.href, item.permission, item.legacy]),
    ]);
    expect(entries).toEqual([
      [
        "Ventas",
        [
          ["Punto de venta", "/orders/new", "orders.capture", false],
          ["Pedidos", "/orders", "records.view", false],
          ["Revisión", "/orders/duplicates", "duplicates.review", false],
          ["Clientes", "/customers", "customers.manage", false],
        ],
      ],
      [
        "Producción",
        [
          ["Tablero", "/production", "production.view", false],
          ["Inventario", "/inventory", "inventory.manage", false],
        ],
      ],
      ["Declaraciones", [["Declaraciones", "/declarations", "declarations.review", false]]],
      [
        "Administración",
        [
          ["Precios", "/prices", "pricing.manage", false],
          ["Cuadre de caja", "/cash-summary", "cash_summary.view", false],
          ["Usuarios", "/users", "users.manage", false],
        ],
      ],
    ]);
  });

  it("orders the landing like NAV_ITEMS in app/web/navigation.py", () => {
    expect(LANDING_ORDER).toEqual([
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
    ]);
  });
});

describe("visibleNavGroups", () => {
  it("gives an admin all four groups and ten entries", () => {
    const groups = visibleNavGroups(ALL);
    expect(groups.map((group) => group.label)).toEqual(["Ventas", "Producción", "Declaraciones", "Administración"]);
    expect(groups.flatMap((group) => group.items)).toHaveLength(10);
  });

  it("gives Producción only to a user with production.view and inventory.manage", () => {
    const groups = visibleNavGroups(new Set(["production.view", "inventory.manage"]));
    expect(groups.map((group) => [group.label, group.items.map((item) => item.label)])).toEqual([
      ["Producción", ["Tablero", "Inventario"]],
    ]);
  });

  it("drops groups left empty and entries the user lacks", () => {
    const groups = visibleNavGroups(new Set(["records.view", "users.manage"]));
    expect(groups.map((group) => [group.label, group.items.map((item) => item.label)])).toEqual([
      ["Ventas", ["Pedidos"]],
      ["Administración", ["Usuarios"]],
    ]);
    expect(visibleNavGroups(new Set())).toEqual([]);
  });
});

describe("the declarations entry", () => {
  it("counts the declarations waiting for review", () => {
    const entry = NAV_GROUPS.flatMap((group) => group.items).find((item) => item.id === "declarations");
    expect(entry?.countLabel).toBe("por revisar");
  });
});

describe("activeNavEntry", () => {
  it("is only the most specific entry when several match", () => {
    expect(activeNavEntry("/orders/duplicates")?.label).toBe("Revisión");
    expect(activeNavEntry("/orders/new")?.label).toBe("Punto de venta");
    expect(activeNavEntry("/orders")?.label).toBe("Pedidos");
    expect(activeNavEntry("/orders/otra")?.label).toBe("Pedidos");
  });

  it("does not depend on the order of the entries", () => {
    const entries = NAV_GROUPS.flatMap((group) => group.items).filter((item) => item.href.startsWith("/orders"));
    expect(entries).toHaveLength(3);
    expect(activeNavEntry("/orders/duplicates", entries)?.id).toBe("review");
    expect(activeNavEntry("/orders/duplicates", [...entries].reverse())?.id).toBe("review");
    expect(activeNavEntry("/orders/new", [...entries].reverse())?.id).toBe("pos");
  });

  it("is Inicio only on / and nothing elsewhere", () => {
    expect(activeNavEntry("/")?.id).toBe("home");
    expect(activeNavEntry("/desconocida")).toBeNull();
    expect(activeNavEntry(null)).toBeNull();
  });
});

describe("isLegacyHref", () => {
  it.each(["/records/search-pdf", "/records/41/edit", "/declaraciones/12", "/declaraciones?tab=x", "/desconocida"])(
    "is a full page load for %s",
    (href) => expect(isLegacyHref(href)).toBe(true),
  );

  it.each(["/", "/production?overdue=true", "/production?order=4", "/orders?order=4", "/orders/new?declaration_id=3", "/orders/duplicates?plate=7", "/inventory", "/prices", "/declarations?declaration=12", "/cash-summary#total"])(
    "goes through the router for %s",
    (href) => expect(isLegacyHref(href)).toBe(false),
  );
});

describe("landingItem", () => {
  it("follows the NAV_ITEMS order", () => {
    expect(landingItem(ALL)?.href).toBe("/orders/new");
    expect(landingItem(PRODUCTION_ROLE)?.href).toBe("/production");
    expect(landingItem(new Set(["records.view"]))?.href).toBe("/orders");
    expect(landingItem(new Set(["cash_summary.view", "declarations.review"]))?.href).toBe("/cash-summary");
  });

  it("is null without any permission", () => {
    expect(landingItem(new Set())).toBeNull();
    expect(landingItem(new Set(["records.delete"]))).toBeNull();
  });
});
