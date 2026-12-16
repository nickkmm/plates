import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DASHBOARD, NOW } from "@/features/dashboard/story-fixtures";
import { ActivityFeed } from "./activity-feed";

const meta = {
  title: "Features/Dashboard/ActivityFeed",
  component: ActivityFeed,
  args: { items: DASHBOARD.activity, now: NOW },
} satisfies Meta<typeof ActivityFeed>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { items: [] } };

export const DefaultNarrow: Story = { ...Default, globals: { viewport: { value: "mobile1" } } };

export const DefaultDark: Story = { ...Default, globals: { theme: "dark" } };
