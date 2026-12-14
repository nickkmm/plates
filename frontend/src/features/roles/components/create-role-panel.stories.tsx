import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { roleKeys } from "../api/role-keys";
import { PERMISSIONS, withSeededQueries } from "../story-fixtures";
import { CreateRolePanel } from "./create-role-panel";

const meta = {
  title: "Features/Roles/CreateRolePanel",
  component: CreateRolePanel,
  args: { open: true, onClose: fn() },
  decorators: [withSeededQueries([[roleKeys.permissions(), PERMISSIONS]])],
} satisfies Meta<typeof CreateRolePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
