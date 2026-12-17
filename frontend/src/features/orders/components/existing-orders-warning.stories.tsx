import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ExistingOrdersWarning } from "./existing-orders-warning";

const ORDERS = ["4127", "4130", "4131"].map((order_number, index) => ({ id: index + 1, order_number }));

const meta = {
  title: "Features/Orders/ExistingOrdersWarning",
  component: ExistingOrdersWarning,
  args: { id: "story-warning", orders: ORDERS.slice(0, 1), linked: true },
} satisfies Meta<typeof ExistingOrdersWarning>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OneOrder: Story = {};

export const SeveralOrders: Story = { args: { orders: ORDERS } };

/** Without records.view. */
export const WithoutLinks: Story = { args: { orders: ORDERS.slice(0, 2), linked: false } };

export const RepeatedInThisOrder: Story = { args: { orders: [], repeated: true } };
