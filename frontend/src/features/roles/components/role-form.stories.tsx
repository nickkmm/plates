import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/errors";
import { ADMIN, BODEGA_WITH_USERS, PERMISSIONS, PRODUCTION } from "../story-fixtures";
import { RoleForm } from "./role-form";

const meta = {
  title: "Features/Roles/RoleForm",
  component: RoleForm,
  args: { formId: "role-form", permissions: PERMISSIONS, onSubmit: fn() },
  render: (args) => (
    <div className="max-w-md">
      <RoleForm {...args} />
    </div>
  ),
} satisfies Meta<typeof RoleForm>;

export default meta;
type Story = StoryObj<typeof meta>;

const saveButton = (
  <div className="flex justify-end">
    <Button type="submit" variant="primary">
      Guardar cambios
    </Button>
  </div>
);

export const Create: Story = {};

export const Custom: Story = { args: { role: BODEGA_WITH_USERS, children: saveButton } };

export const System: Story = { args: { role: PRODUCTION, children: saveButton } };

export const Admin: Story = { args: { role: ADMIN } };

export const LongLabel: Story = {
  args: {
    role: { ...BODEGA_WITH_USERS, label: "Encargado de despachos y entregas de la sede principal" },
    children: saveButton,
  },
};

export const LabelTaken: Story = {
  name: "409 role_label_exists",
  args: { error: new ApiError(409, "role_label_exists", "Ya existe un rol con ese nombre.") },
};

export const NoPermission: Story = {
  name: "400 permissions",
  args: { error: new ApiError(400, "invalid_fields", "Revisa los campos.", { permissions: "Marca al menos un permiso." }) },
};

export const Banner: Story = {
  name: "409 role_in_use (banner)",
  args: {
    role: BODEGA_WITH_USERS,
    children: saveButton,
    error: new ApiError(409, "role_in_use", "No se puede eliminar un rol con usuarios asignados."),
  },
};

export const Pending: Story = { args: { role: BODEGA_WITH_USERS, pending: true } };
