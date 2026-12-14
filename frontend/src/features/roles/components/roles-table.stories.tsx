import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { RoleSummary } from "../schemas";
import { ROLES } from "../story-fixtures";
import { RolesTable } from "./roles-table";

function makeRoles(count: number): RoleSummary[] {
  return Array.from({ length: count }, (_, index) => ({
    name: `custom_${index}`,
    label: `Rol ${index + 1}`,
    is_system: false,
    user_count: index % 3,
    permission_count: (index % 4) + 1,
  }));
}

const meta = {
  title: "Features/Roles/RolesTable",
  component: RolesTable,
  args: { roles: ROLES, onOpen: fn(), onRetry: fn(), onCreate: fn() },
} satisfies Meta<typeof RolesTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Seeded: Story = {};

export const ManyRows: Story = { args: { roles: [...ROLES, ...makeRoles(30)] } };

export const OneRow: Story = { args: { roles: ROLES.slice(0, 1) } };

export const Loading: Story = { args: { roles: [], loading: true } };

export const Empty: Story = { args: { roles: [] } };

export const ErrorState: Story = {
  name: "Error",
  args: { roles: [], error: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." },
};

export const LongLabel: Story = {
  args: {
    roles: ROLES.map((role, index) =>
      index === 2 ? { ...role, label: "Encargado de despachos y entregas de la sede principal" } : role,
    ),
  },
};
