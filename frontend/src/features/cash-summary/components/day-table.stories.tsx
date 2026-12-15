import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DayTable } from "./day-table";

const meta = {
  title: "Features/CashSummary/DayTable",
  component: DayTable,
  args: {
    day: {
      order_date: "2026-12-01",
      subtotal: 130000,
      rows: [{ payment_method: "EFECTIVO", plate_count: 2, quantity: 2, total: 130000 }],
    },
  },
} satisfies Meta<typeof DayTable>;

export default meta;
type Story = StoryObj<typeof meta>;

// The same story under the dark theme.
const dark = { globals: { theme: "dark" } };

export const OneRow: Story = {};
export const OneRowDark: Story = { ...OneRow, ...dark };

export const ManyRows: Story = {
  args: {
    day: {
      order_date: "2026-12-02",
      subtotal: 1250000,
      rows: [
        { payment_method: "CRÉDITO", plate_count: 4, quantity: 4, total: 260000 },
        { payment_method: "EFECTIVO", plate_count: 8, quantity: 9, total: 585000 },
        { payment_method: "OTROS", plate_count: 1, quantity: 1, total: 65000 },
        { payment_method: "SIN FORMA DE PAGO", plate_count: 2, quantity: 2, total: 130000 },
        { payment_method: "TRANSFERENCIA", plate_count: 3, quantity: 3, total: 210000 },
      ],
    },
  },
};
export const ManyRowsDark: Story = { ...ManyRows, ...dark };

export const LongValues: Story = {
  args: {
    day: {
      order_date: "2026-12-03",
      subtotal: 987654321,
      rows: [
        { payment_method: "SIN FORMA DE PAGO", plate_count: 12345, quantity: 23456, total: 543210987 },
        { payment_method: "TRANSFERENCIA", plate_count: 9876, quantity: 9876, total: 444443334 },
      ],
    },
  },
};
export const LongValuesDark: Story = { ...LongValues, ...dark };
