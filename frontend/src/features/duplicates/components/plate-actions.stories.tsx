import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PlateActions } from "./plate-actions";

const meta = {
  title: "Features/Duplicates/PlateActions",
  component: PlateActions,
  args: { onResolve: fn(), onEdit: fn(), onDelete: fn(), saving: false },
} satisfies Meta<typeof PlateActions>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Ready: Story = {};
export const ReadyDark: Story = { ...Ready, ...dark };

export const Saving: Story = { args: { saving: true } };
export const SavingDark: Story = { ...Saving, ...dark };
