import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { Role } from "../schemas";
import { UserFilters } from "./user-filters";

const ROLES: Role[] = [
  { name: "admin", label: "Administrador", is_system: true, user_count: 1, permission_count: 13 },
  { name: "point_of_sale", label: "Punto de venta", is_system: true, user_count: 2, permission_count: 6 },
  { name: "production", label: "Producción", is_system: true, user_count: 2, permission_count: 4 },
  { name: "custom_1a2b3c4d", label: "Bodega", is_system: false, user_count: 0, permission_count: 1 },
];

const meta = {
  title: "Features/Users/UserFilters",
  component: UserFilters,
  args: {
    search: "",
    onSearchChange: fn(),
    roles: ROLES,
    role: "",
    onRoleChange: fn(),
    active: null,
    onActiveChange: fn(),
    onClear: fn(),
  },
} satisfies Meta<typeof UserFilters>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoFilters: Story = {};

export const Filtered: Story = { args: { search: "caj", role: "production", active: "true" } };

export const RolesLoading: Story = { args: { roles: [] } };
