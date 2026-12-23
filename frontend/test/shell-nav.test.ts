import { describe, expect, it } from "vitest";
import { activeNavEntry, HOME_ITEM, isFullPageHref, LANDING_ORDER, landingItem, NAV_GROUPS, visibleNavGroups } from "@/features/shell";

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
  "customer_pedidos.review",
  "pricing.manage",
  "cash_summary.view",
  "users.manage",
]);
// The seeded production role (app/migrations/0015_roles_and_permissions.sql).
const PRODUCTION_ROLE = new Set(["records.view", "production.view", "production.manage", "production.deliver"]);

describe("nav config", () => {
  it("has Inicio on / apart from the groups", () => {
    expect([HOME_ITEM.label, HOME_ITEM.href]).toEqual(["Inicio", "/"]);
  });

  it("lists every entry with its URL and permission", () => {
    const entries = NAV_GROUPS.map((group) => [
      group.label,
      group.items.map((item) => [item.label, item.href, item.permission]),
    ]);
    expect(entries).toEqual([
      [
        "Ventas",
        [
          ["Punto de venta", "/orders/new", "orders.capture"],
          ["Pedidos", "/orders", "records.view"],
          ["Pedidos de clientes", "/customer-pedidos", "customer_pedidos.review"],
          ["Revisión", "/orders/duplicates", "duplicates.review"],
          ["Clientes", "/customers", "customers.manage"],
        ],
      ],
      [
        "Producción",
        [
          ["Tablero", "/production", "production.view"],
          ["Inventario", "/inventory", "inventory.manage"],
        ],
      ],
      ["Declaraciones", [["Declaraciones", "/declarations", "declarations.review"]]],
      [
        "Administración",
        [
          ["Precios", "/prices", "pricing.manage"],
          ["Cuadre de caja", "/cash-summary", "cash_summary.view"],
          ["Usuarios", "/users", "users.manage"],
        ],
      ],
    ]);
  });

  it("orders the landing screens", () => {
    expect(LANDING_ORDER).toEqual([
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
    ]);
  });
});

describe("visibleNavGroups", () => {
  it("gives an admin all four groups and eleven entries", () => {
    const groups = visibleNavGroups(ALL);
    expect(groups.map((group) => group.label)).toEqual(["Ventas", "Producción", "Declaraciones", "Administración"]);
    expect(groups.flatMap((group) => group.items)).toHaveLength(11);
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

describe("the entries with a count", () => {
  it.each([
    ["declarations", "por revisar"],
    ["customer-pedidos", "por atender"],
  ])("%s counts what is %s", (id, countLabel) => {
    const entry = NAV_GROUPS.flatMap((group) => group.items).find((item) => item.id === id);
    expect(entry?.countLabel).toBe(countLabel);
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

describe("isFullPageHref", () => {
  it.each(["/api/cash-summary/pdf?from=", "/records/42", "/desconocida"])(
    "is a full page load for %s",
    (href) => expect(isFullPageHref(href)).toBe(true),
  );

  it.each(["/", "/orders", "/orders/new?x=1", "/production?overdue=true", "/orders?order=4", "/orders/duplicates?plate=7", "/inventory", "/prices", "/declarations?declaration=12", "/customer-pedidos?pedido=7", "/cash-summary#total"])(
    "goes through the router for %s",
    (href) => expect(isFullPageHref(href)).toBe(false),
  );
});

describe("landingItem", () => {
  it("follows the NAV_ITEMS order", () => {
    expect(landingItem(ALL)?.href).toBe("/orders/new");
    expect(landingItem(PRODUCTION_ROLE)?.href).toBe("/production");
    expect(landingItem(new Set(["customer_pedidos.review", "production.view"]))?.href).toBe("/customer-pedidos");
    expect(landingItem(new Set(["records.view"]))?.href).toBe("/orders");
    expect(landingItem(new Set(["cash_summary.view", "declarations.review"]))?.href).toBe("/cash-summary");
  });

  it("is null without any permission", () => {
    expect(landingItem(new Set())).toBeNull();
    expect(landingItem(new Set(["records.delete"]))).toBeNull();
  });
});
