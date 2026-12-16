import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DASHBOARD } from "@/features/dashboard/story-fixtures";
import { AttentionList } from "./attention-list";

const meta = {
  title: "Features/Dashboard/AttentionList",
  component: AttentionList,
  args: { items: DASHBOARD.attention },
} satisfies Meta<typeof AttentionList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { items: [] } };

export const DefaultNarrow: Story = { ...Default, globals: { viewport: { value: "mobile1" } } };

export const DefaultDark: Story = { ...Default, globals: { theme: "dark" } };
