import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { KpiStrip } from "./kpi-strip";

const meta = {
  title: "Features/CashSummary/KpiStrip",
  component: KpiStrip,
  args: {
    total: 130000,
    totalsByPaymentMethod: [{ payment_method: "EFECTIVO", total: 130000 }],
  },
} satisfies Meta<typeof KpiStrip>;

export default meta;
type Story = StoryObj<typeof meta>;

// The same story under the dark theme.
const dark = { globals: { theme: "dark" } };

export const OneMethod: Story = {};
export const OneMethodDark: Story = { ...OneMethod, ...dark };

export const FiveMethods: Story = {
  args: {
    total: 12845000,
    totalsByPaymentMethod: [
      { payment_method: "CRÉDITO", total: 3200000 },
      { payment_method: "EFECTIVO", total: 4815000 },
      { payment_method: "OTROS", total: 90000 },
      { payment_method: "SIN FORMA DE PAGO", total: 240000 },
      { payment_method: "TRANSFERENCIA", total: 4500000 },
    ],
  },
};
export const FiveMethodsDark: Story = { ...FiveMethods, ...dark };

export const ZeroTotal: Story = { args: { total: 0, totalsByPaymentMethod: [] } };
export const ZeroTotalDark: Story = { ...ZeroTotal, ...dark };
