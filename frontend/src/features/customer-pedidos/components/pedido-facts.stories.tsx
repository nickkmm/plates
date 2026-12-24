import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PedidoFacts } from "./pedido-facts";
import { ATTENDED_PEDIDO, RETURNED_PEDIDO, storyPedido } from "./story-fixtures";

const meta = {
  title: "Features/CustomerPedidos/PedidoFacts",
  component: PedidoFacts,
  args: { pedido: storyPedido(7), canOpenCustomers: true },
} satisfies Meta<typeof PedidoFacts>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Sent: Story = {};
export const SentDark: Story = { ...Sent, ...dark };

export const Returned: Story = { args: { pedido: RETURNED_PEDIDO } };
export const ReturnedDark: Story = { ...Returned, ...dark };

export const Attended: Story = { args: { pedido: ATTENDED_PEDIDO, canOpenCustomers: false } };
export const AttendedDark: Story = { ...Attended, ...dark };

export const WithoutCustomer: Story = { args: { pedido: storyPedido(7, { customer: null, payment_method: null }) } };
export const WithoutCustomerDark: Story = { ...WithoutCustomer, ...dark };
