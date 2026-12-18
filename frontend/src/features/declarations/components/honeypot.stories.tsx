import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Honeypot } from "./honeypot";

// Off screen on purpose: the story shows nothing.
const meta = {
  title: "Features/Declarations/Honeypot",
  component: Honeypot,
} satisfies Meta<typeof Honeypot>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Hidden: Story = {};
