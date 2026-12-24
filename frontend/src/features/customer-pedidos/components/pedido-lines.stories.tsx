import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PedidoLines } from "./pedido-lines";
import { storyPedido, WARNED_PEDIDO } from "./story-fixtures";

const meta = {
  title: "Features/CustomerPedidos/PedidoLines",
  component: PedidoLines,
  args: { pedido: storyPedido(7), canOpenOrders: true },
} satisfies Meta<typeof PedidoLines>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Lines: Story = {};
export const LinesDark: Story = { ...Lines, ...dark };

export const MissingTariff: Story = { args: { pedido: WARNED_PEDIDO } };
export const MissingTariffDark: Story = { ...MissingTariff, ...dark };
