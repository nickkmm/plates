import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SessionProvider, sessionKeys } from "@/lib/auth";
import { roleKeys } from "../api/role-keys";
import { ROLES, withSeededQueries } from "../story-fixtures";
import { RolesScreen } from "./roles-screen";

function me(permissions: string[]) {
  return { user: { id: 1, username: "admin" }, permissions };
}

const meta = {
  title: "Features/Roles/RolesScreen",
  component: RolesScreen,
  render: () => (
    <SessionProvider>
      <RolesScreen />
    </SessionProvider>
  ),
} satisfies Meta<typeof RolesScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Allowed: Story = {
  decorators: [withSeededQueries([[sessionKeys.me(), me(["users.manage"])], [roleKeys.lists(), ROLES]])],
};

export const WithoutPermission: Story = {
  decorators: [withSeededQueries([[sessionKeys.me(), me(["production.view"])]])],
};
