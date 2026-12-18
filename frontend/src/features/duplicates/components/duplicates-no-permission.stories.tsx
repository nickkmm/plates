import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DuplicatesNoPermission } from "./duplicates-no-permission";

const meta = {
  title: "Features/Duplicates/DuplicatesNoPermission",
  component: DuplicatesNoPermission,
} satisfies Meta<typeof DuplicatesNoPermission>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const NoPermission: Story = {};
export const NoPermissionDark: Story = { ...NoPermission, ...dark };
