import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { roleKeys } from "../api/role-keys";
import { ADMIN, BODEGA_WITH_USERS, DESPACHOS, PERMISSIONS, PRODUCTION, withSeededQueries } from "../story-fixtures";
import { RolePanel } from "./role-panel";

const seed = withSeededQueries([
  [roleKeys.permissions(), PERMISSIONS],
  ...[ADMIN, PRODUCTION, BODEGA_WITH_USERS, DESPACHOS].map((role) => [roleKeys.detail(role.name), role] as const),
]);

const meta = {
  title: "Features/Roles/RolePanel",
  component: RolePanel,
  args: { name: DESPACHOS.name, open: true, onClose: () => {} },
  decorators: [seed],
  render: function Render(args) {
    const [open, setOpen] = useState(args.open);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Abrir rol</Button>
        <RolePanel {...args} open={open} onClose={() => setOpen(false)} />
      </>
    );
  },
} satisfies Meta<typeof RolePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CustomWithoutUsers: Story = {};

export const CustomWithUsers: Story = { args: { name: BODEGA_WITH_USERS.name } };

export const System: Story = { args: { name: PRODUCTION.name } };

export const Admin: Story = { args: { name: ADMIN.name } };
