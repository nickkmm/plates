import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { landingItem } from "@/features/shell";
import { FirstScreenLink } from "./first-screen-link";

const meta = {
  title: "Features/Dashboard/FirstScreenLink",
  component: FirstScreenLink,
  args: { screen: landingItem(new Set(["orders.capture"]))! },
} satisfies Meta<typeof FirstScreenLink>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
