import { describe, expect, it } from "vitest";
import { LANDING_ORDER, NAV_GROUPS, landingHref, visibleNavGroups } from "@/features/shell";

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
  it("lists every entry with its URL, permission and legacy flag", () => {
    const entries = NAV_GROUPS.map((group) => [
      group.label,
      group.items.map((item) => [item.label, item.href, item.permission, item.legacy]),
    ]);
    expect(entries).toEqual([
      [
        "Ventas",
        [
          ["Punto de venta", "/ingest", "orders.capture", true],
          ["Pedidos", "/records", "records.view", true],
          ["Revisión", "/review", "duplicates.review", true],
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
      "ingest",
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

describe("landingHref", () => {
  it("follows the NAV_ITEMS order", () => {
    expect(landingHref(ALL)).toBe("/ingest");
    expect(landingHref(PRODUCTION_ROLE)).toBe("/production");
    expect(landingHref(new Set(["records.view"]))).toBe("/records");
    expect(landingHref(new Set(["cash_summary.view", "declarations.review"]))).toBe("/cash-summary");
  });

  it("is null without any permission", () => {
    expect(landingHref(new Set())).toBeNull();
    expect(landingHref(new Set(["records.delete"]))).toBeNull();
  });
});
