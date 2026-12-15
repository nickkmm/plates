import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { MissingPriceNotice } from "./missing-price-notice";

const meta = {
  title: "Features/CashSummary/MissingPriceNotice",
  component: MissingPriceNotice,
  args: {
    missingPrice: { plate_count: 1, orders: [{ id: 41, order_number: "4127" }] },
  },
} satisfies Meta<typeof MissingPriceNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

// The same story under the dark theme.
const dark = { globals: { theme: "dark" } };

export const OnePlate: Story = {};
export const OnePlateDark: Story = { ...OnePlate, ...dark };

export const ManyPlatesAndOrders: Story = {
  args: {
    missingPrice: {
      plate_count: 14,
      orders: Array.from({ length: 9 }, (_, index) => ({ id: 50 + index, order_number: String(4130 + index) })),
    },
  },
};
export const ManyPlatesAndOrdersDark: Story = { ...ManyPlatesAndOrders, ...dark };
