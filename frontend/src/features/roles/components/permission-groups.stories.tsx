import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { groupPermissions } from "../schemas";
import { PERMISSIONS } from "../story-fixtures";
import { PermissionGroups } from "./permission-groups";

const meta = {
  title: "Features/Roles/PermissionGroups",
  component: PermissionGroups,
  args: { id: "permissions", groups: groupPermissions(PERMISSIONS), value: ["inventory.manage"], onChange: () => {} },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <div className="max-w-md">
        <PermissionGroups {...args} value={value} onChange={setValue} />
      </div>
    );
  },
} satisfies Meta<typeof PermissionGroups>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneChecked: Story = {};

export const NoneChecked: Story = { args: { value: [] } };

export const AllCheckedAndDisabled: Story = {
  name: "Administrador (read-only)",
  args: { value: PERMISSIONS.map((permission) => permission.code), disabled: true },
};

export const OtherGroup: Story = {
  name: "Unknown prefix (Otros)",
  args: {
    groups: groupPermissions([...PERMISSIONS, { code: "reports.view", label: "Ver los informes de gestión de la sede" }]),
  },
};

export const FieldError: Story = { args: { value: [], error: "Marca al menos un permiso." } };
