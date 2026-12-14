import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ApiError } from "@/lib/api/errors";
import type { ManagedUser, Role } from "../schemas";
import { UserEditForm } from "./user-edit-form";

const ROLES: Role[] = [
  { name: "admin", label: "Administrador", is_system: true, user_count: 1, permission_count: 13 },
  { name: "point_of_sale", label: "Punto de venta", is_system: true, user_count: 2, permission_count: 6 },
  { name: "production", label: "Producción", is_system: true, user_count: 2, permission_count: 4 },
  { name: "custom_1a2b3c4d", label: "Bodega", is_system: false, user_count: 0, permission_count: 1 },
];

const USER: ManagedUser = {
  id: 1,
  username: "admin",
  roles: ["admin"],
  active: true,
  created_at: "2026-01-05T15:00:00Z",
};

const meta = {
  title: "Features/Users/UserEditForm",
  component: UserEditForm,
  args: { user: USER, roles: ROLES, onSubmit: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof UserEditForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Active: Story = {};

export const Inactive: Story = { args: { user: { ...USER, id: 2, username: "cajero.norte", roles: ["point_of_sale"], active: false } } };

export const NoRoles: Story = { args: { user: { ...USER, id: 3, username: "sin.roles", roles: [] } } };

export const OwnAdminRole: Story = {
  name: "409 cannot_remove_own_admin",
  args: { error: new ApiError(409, "cannot_remove_own_admin", "No puedes quitarte el rol de administrador.") },
};

export const LastActiveAdmin: Story = {
  name: "409 last_active_admin",
  args: { error: new ApiError(409, "last_active_admin", "Debe quedar al menos un administrador activo.") },
};

export const DeactivateSelf: Story = {
  name: "409 cannot_deactivate_self",
  args: { error: new ApiError(409, "cannot_deactivate_self", "No puedes desactivar tu propio usuario.") },
};

export const InvalidRoles: Story = {
  name: "400 invalid_fields",
  args: {
    error: new ApiError(400, "invalid_fields", "Revisa los campos marcados e intenta de nuevo.", {
      roles: "Elige un rol válido.",
    }),
  },
};

export const Banner: Story = {
  args: { error: new ApiError(404, "not_found", "No encontramos lo que buscabas.") },
};

export const Saving: Story = { args: { pending: true } };
