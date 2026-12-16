import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DASHBOARD } from "@/features/dashboard/story-fixtures";
import { BlankStockList } from "./blank-stock-list";

const meta = {
  title: "Features/Dashboard/BlankStockList",
  component: BlankStockList,
  args: { blanks: DASHBOARD.blanks },
} satisfies Meta<typeof BlankStockList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const DefaultNarrow: Story = { ...Default, globals: { viewport: { value: "mobile1" } } };

export const DefaultDark: Story = { ...Default, globals: { theme: "dark" } };
