import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SendProgress } from "./send-progress";

const meta = {
  title: "Features/Declarations/SendProgress",
  component: SendProgress,
} satisfies Meta<typeof SendProgress>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Preparing: Story = { args: { percent: null } };

export const Uploading: Story = { args: { percent: 37 } };

export const Registering: Story = { args: { percent: 100 } };
