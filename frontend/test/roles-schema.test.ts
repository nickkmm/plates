import { describe, expect, it } from "vitest";
import { deleteBlockedReason, groupPermissions, permissionCountText, placeRoleApiError, roleChanges } from "@/features/roles";
import { ApiError, networkError } from "@/lib/api/errors";

const CATALOG = [
  { code: "orders.capture", label: "Registrar y editar órdenes" },
  { code: "cash_summary.view", label: "Ver el cuadre de caja" },
  { code: "declarations.review", label: "Revisar declaraciones" },
  { code: "production.view", label: "Ver el tablero de producción" },
  { code: "records.view", label: "Consultar registros" },
  { code: "inventory.manage", label: "Gestionar inventario" },
  { code: "users.manage", label: "Gestionar usuarios y roles" },
];

describe("groupPermissions", () => {
  it("puts each code under its sidebar group, in the sidebar's order, keeping the catalog order", () => {
    expect(groupPermissions(CATALOG).map((group) => [group.label, group.permissions.map((p) => p.code)])).toEqual([
      ["Ventas", ["orders.capture", "records.view"]],
      ["Producción", ["production.view", "inventory.manage"]],
      ["Declaraciones", ["declarations.review"]],
      ["Administración", ["cash_summary.view", "users.manage"]],
    ]);
  });

  it("puts the customer pedidos under Ventas", () => {
    const review = { code: "customer_pedidos.review", label: "Revisar pedidos de clientes" };
    expect(groupPermissions([review])).toEqual([{ label: "Ventas", permissions: [review] }]);
  });

  it("puts an unknown prefix under Otros, last, and leaves empty groups out", () => {
    const groups = groupPermissions([
      { code: "reports.view", label: "Ver informes" },
      { code: "inventory.manage", label: "Gestionar inventario" },
    ]);
    expect(groups.map((group) => group.label)).toEqual(["Producción", "Otros"]);
    expect(groups[1].permissions).toEqual([{ code: "reports.view", label: "Ver informes" }]);
  });

  it("groups nothing into nothing", () => {
    expect(groupPermissions([])).toEqual([]);
  });
});

describe("placeRoleApiError", () => {
  it("puts invalid_fields under their fields", () => {
    const error = new ApiError(400, "invalid_fields", "Revisa los campos.", {
      label: "Escribe el nombre del rol.",
      permissions: "Marca al menos un permiso.",
    });
    expect(placeRoleApiError(error)).toEqual({
      fields: { label: "Escribe el nombre del rol.", permissions: "Marca al menos un permiso." },
      banner: null,
    });
  });

  it("puts a taken label under the label", () => {
    const error = new ApiError(409, "role_label_exists", "Ya existe un rol con ese nombre.");
    expect(placeRoleApiError(error)).toEqual({ fields: { label: "Ya existe un rol con ese nombre." }, banner: null });
  });

  it.each([
    new ApiError(409, "role_in_use", "No se puede eliminar un rol con usuarios asignados."),
    new ApiError(409, "system_role", "No se puede eliminar un rol del sistema."),
    new ApiError(409, "admin_role_read_only", "El rol de administrador siempre tiene todos los permisos."),
    new ApiError(400, "invalid_body", "No pudimos leer los datos del rol."),
    new ApiError(400, "invalid_fields", "Revisa los campos.", { name: "Otro campo." }),
    new ApiError(403, "forbidden", "No tienes permiso."),
    new ApiError(404, "not_found", "No encontramos lo que buscas."),
    networkError(),
  ])("puts $code ($status) in the banner", (error) => {
    expect(placeRoleApiError(error)).toEqual({ fields: {}, banner: error.message });
  });
});

describe("permissionCountText and deleteBlockedReason", () => {
  const role = { name: "custom_1", label: "Bodega", is_system: false, user_count: 0, permission_count: 1 };

  it("says Todos for admin and counts with real plurals otherwise", () => {
    expect(permissionCountText({ ...role, name: "admin", is_system: true, permission_count: 13 })).toBe("Todos");
    expect(permissionCountText(role)).toBe("1 permiso");
    expect(permissionCountText({ ...role, permission_count: 3 })).toBe("3 permisos");
  });

  it("says why a system role or a held role can't be deleted", () => {
    expect(deleteBlockedReason({ is_system: true, user_count: 0 })).toBe("No se puede eliminar un rol del sistema.");
    expect(deleteBlockedReason({ is_system: false, user_count: 1 })).toBe("No se puede eliminar: 1 usuario tiene este rol.");
    expect(deleteBlockedReason({ is_system: false, user_count: 4 })).toBe(
      "No se puede eliminar: 4 usuarios tienen este rol.",
    );
    expect(deleteBlockedReason({ is_system: false, user_count: 0 })).toBeNull();
  });
});

describe("roleChanges", () => {
  const stored = { name: "custom_1", label: "Bodega", is_system: false, user_count: 0, permissions: ["inventory.manage"] };

  it("sends only what changed", () => {
    expect(roleChanges(stored, { label: "Bodega", permissions: ["inventory.manage"] })).toEqual({});
    expect(roleChanges(stored, { label: "Almacén", permissions: ["inventory.manage"] })).toEqual({ label: "Almacén" });
    expect(roleChanges(stored, { label: "Bodega", permissions: ["records.view", "inventory.manage"] })).toEqual({
      permissions: ["inventory.manage", "records.view"],
    });
  });

  it("never sends a system role's label", () => {
    expect(roleChanges({ ...stored, is_system: true }, { label: "Otro", permissions: ["records.view"] })).toEqual({
      permissions: ["records.view"],
    });
  });
});
