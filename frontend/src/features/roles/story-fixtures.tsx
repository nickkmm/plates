import type { Decorator } from "@storybook/nextjs-vite";
import { QueryClient, QueryClientProvider, type QueryKey } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { Permission, RoleDetail, RoleSummary } from "@/features/roles/schemas";

// The data the roles stories render: the seeded roles and the real catalog.
export const PERMISSIONS: Permission[] = [
  { code: "orders.capture", label: "Registrar y editar órdenes" },
  { code: "cash_summary.view", label: "Ver el cuadre de caja" },
  { code: "declarations.review", label: "Revisar declaraciones" },
  { code: "production.view", label: "Ver el tablero de producción" },
  { code: "production.manage", label: "Cambiar el estado de producción" },
  { code: "production.deliver", label: "Marcar órdenes como entregadas" },
  { code: "records.view", label: "Consultar registros" },
  { code: "records.delete", label: "Eliminar órdenes" },
  { code: "duplicates.review", label: "Revisar posibles duplicados" },
  { code: "inventory.manage", label: "Gestionar inventario" },
  { code: "pricing.manage", label: "Editar precios" },
  { code: "customers.manage", label: "Gestionar clientes" },
  { code: "users.manage", label: "Gestionar usuarios y roles" },
  { code: "customer_pedidos.review", label: "Revisar pedidos de clientes" },
];

export const ADMIN: RoleDetail = {
  name: "admin",
  label: "Administrador",
  is_system: true,
  user_count: 1,
  permissions: PERMISSIONS.map((permission) => permission.code).sort(),
};
export const PRODUCTION: RoleDetail = {
  name: "production",
  label: "Producción",
  is_system: true,
  user_count: 3,
  permissions: ["production.manage", "production.view", "records.view"],
};
export const BODEGA_WITH_USERS: RoleDetail = {
  name: "custom_1a2b3c4d",
  label: "Bodega",
  is_system: false,
  user_count: 2,
  permissions: ["inventory.manage"],
};
export const BODEGA_ONE_USER: RoleDetail = { ...BODEGA_WITH_USERS, user_count: 1 };
export const DESPACHOS: RoleDetail = {
  name: "custom_9f8e7d6c",
  label: "Despachos",
  is_system: false,
  user_count: 0,
  permissions: ["orders.capture", "records.view"],
};

export function summaryOf(role: RoleDetail): RoleSummary {
  return {
    name: role.name,
    label: role.label,
    is_system: role.is_system,
    user_count: role.user_count,
    permission_count: role.permissions.length,
  };
}

export const ROLES: RoleSummary[] = [ADMIN, PRODUCTION, BODEGA_WITH_USERS, DESPACHOS].map(summaryOf);

/**
 * Renders the story with a query cache that already holds `seed` (never
 * refetched) and an in-memory URL: the screen's containers read their data
 * from it instead of the API.
 */
export function withSeededQueries(seed: readonly (readonly [QueryKey, unknown])[]): Decorator {
  return function SeededQueries(Story) {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    for (const [key, data] of seed) client.setQueryData(key, data);
    return (
      <QueryClientProvider client={client}>
        <NuqsTestingAdapter hasMemory>
          <Story />
        </NuqsTestingAdapter>
      </QueryClientProvider>
    );
  };
}
