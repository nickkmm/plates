import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { roleKeys } from "../api/role-keys";
import { ROLES, withSeededQueries } from "../story-fixtures";
import { RolesView } from "./roles-view";

const meta = {
  title: "Features/Roles/RolesView",
  component: RolesView,
  decorators: [withSeededQueries([[roleKeys.lists(), ROLES]])],
} satisfies Meta<typeof RolesView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Seeded: Story = {};

export const Empty: Story = { decorators: [withSeededQueries([[roleKeys.lists(), []]])] };
