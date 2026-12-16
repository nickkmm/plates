import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { OrderNewNoPermission } from "./order-new-no-permission";

const meta = {
  title: "Features/Orders/OrderNewNoPermission",
  component: OrderNewNoPermission,
} satisfies Meta<typeof OrderNewNoPermission>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
