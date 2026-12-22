import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SaveStatus } from "./save-status";

const meta = {
  title: "Features/Portal/SaveStatus",
  component: SaveStatus,
  args: { status: "saved" },
} satisfies Meta<typeof SaveStatus>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Saved: Story = {};

export const Saving: Story = { args: { status: "saving" } };

export const Idle: Story = { args: { status: "idle" } };
