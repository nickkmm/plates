import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PricesNoPermission } from "./prices-no-permission";

const meta = {
  title: "Features/Pricing/PricesNoPermission",
  component: PricesNoPermission,
} satisfies Meta<typeof PricesNoPermission>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoPermission: Story = {};
