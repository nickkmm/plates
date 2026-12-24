import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PedidoLineItem } from "./pedido-line-item";
import { RANGE_LINE, storyLine, WARNED_LINE } from "./story-fixtures";

const meta = {
  title: "Features/CustomerPedidos/PedidoLineItem",
  component: PedidoLineItem,
  args: { line: storyLine(1), canOpenOrders: true },
  decorators: [(Story) => <ul><Story /></ul>],
} satisfies Meta<typeof PedidoLineItem>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Plate: Story = {};
export const PlateDark: Story = { ...Plate, ...dark };

export const Range: Story = { args: { line: RANGE_LINE } };
export const RangeDark: Story = { ...Range, ...dark };

export const WithWarnings: Story = { args: { line: WARNED_LINE } };
export const WithWarningsDark: Story = { ...WithWarnings, ...dark };
