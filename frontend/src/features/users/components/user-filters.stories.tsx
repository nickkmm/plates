import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { Role } from "../schemas";
import { UserFilters } from "./user-filters";

const ROLES: Role[] = [
  { name: "admin", label: "Administrador" },
  { name: "point_of_sale", label: "Punto de venta" },
  { name: "production", label: "Producción" },
  { name: "custom_1a2b3c4d", label: "Bodega" },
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
