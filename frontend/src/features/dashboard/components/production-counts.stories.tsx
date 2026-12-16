import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DASHBOARD } from "@/features/dashboard/story-fixtures";
import { ProductionCounts } from "./production-counts";

const meta = {
  title: "Features/Dashboard/ProductionCounts",
  component: ProductionCounts,
  args: { counts: DASHBOARD.production },
} satisfies Meta<typeof ProductionCounts>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const DefaultNarrow: Story = { ...Default, globals: { viewport: { value: "mobile1" } } };

export const DefaultDark: Story = { ...Default, globals: { theme: "dark" } };
