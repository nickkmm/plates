import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { NOW } from "@/features/dashboard/story-fixtures";
import { DashboardHead } from "./dashboard-head";

const meta = {
  title: "Features/Dashboard/DashboardHead",
  component: DashboardHead,
  args: { username: "ana", now: NOW, cashSummary: true },
} satisfies Meta<typeof DashboardHead>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithoutCashSummary: Story = { args: { cashSummary: false } };

export const DefaultDark: Story = { ...Default, globals: { theme: "dark" } };
