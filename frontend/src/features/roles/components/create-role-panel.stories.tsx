import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { roleKeys } from "../api/role-keys";
import { PERMISSIONS, withSeededQueries } from "../story-fixtures";
import { CreateRolePanel } from "./create-role-panel";

const meta = {
  title: "Features/Roles/CreateRolePanel",
  component: CreateRolePanel,
  args: { open: true, onClose: () => {} },
  decorators: [withSeededQueries([[roleKeys.permissions(), PERMISSIONS]])],
  render: function Render(args) {
    const [open, setOpen] = useState(args.open);
    return (
      <>
        <Button onClick={() => setOpen(true)}>Nuevo rol</Button>
        <CreateRolePanel open={open} onClose={() => setOpen(false)} />
      </>
    );
  },
} satisfies Meta<typeof CreateRolePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
