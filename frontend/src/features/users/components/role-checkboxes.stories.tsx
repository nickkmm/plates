import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import type { Role } from "../schemas";
import { RoleCheckboxes } from "./role-checkboxes";

const ROLES: Role[] = [
  { name: "admin", label: "Administrador", is_system: true, user_count: 1, permission_count: 13 },
  { name: "point_of_sale", label: "Punto de venta", is_system: true, user_count: 2, permission_count: 6 },
  { name: "production", label: "Producción", is_system: true, user_count: 2, permission_count: 4 },
  { name: "custom_1a2b3c4d", label: "Bodega", is_system: false, user_count: 0, permission_count: 1 },
];

const meta = {
  title: "Features/Users/RoleCheckboxes",
  component: RoleCheckboxes,
  args: { id: "roles", roles: ROLES, value: ["production"], onChange: () => {} },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <div className="max-w-md">
        <RoleCheckboxes {...args} value={value} onChange={setValue} />
      </div>
    );
  },
} satisfies Meta<typeof RoleCheckboxes>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneChecked: Story = {};

export const NoneChecked: Story = { args: { value: [] } };

export const LongLabel: Story = {
  args: { roles: [...ROLES, { name: "custom_9f8e7d6c", label: "Encargado de despachos y entregas de la sede principal", is_system: false, user_count: 0, permission_count: 1 }] },
};

export const Disabled: Story = { args: { disabled: true } };

export const NoRoleError: Story = { args: { value: [], error: "Elige al menos un rol." } };

export const OwnAdminError: Story = {
  name: "409 cannot_remove_own_admin",
  args: { value: ["production"], error: "No puedes quitarte el rol de administrador." },
};

export const LastAdminError: Story = {
  name: "409 last_active_admin",
  args: { value: ["production"], error: "Debe quedar al menos un administrador activo." },
};
