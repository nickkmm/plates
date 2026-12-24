import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "@/components/ui/button";
import { PedidoDetail } from "./pedido-detail";
import { ATTENDED_PEDIDO, RETURNED_PEDIDO, storyPedido, WARNED_PEDIDO } from "./story-fixtures";

const meta = {
  title: "Features/CustomerPedidos/PedidoDetail",
  component: PedidoDetail,
  args: {
    pedido: storyPedido(7),
    banner: null,
    actions: <Button variant="ghost">Devolver para corregir</Button>,
    canOpenOrders: true,
    canOpenCustomers: true,
  },
} satisfies Meta<typeof PedidoDetail>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const ToAttend: Story = {};
export const ToAttendDark: Story = { ...ToAttend, ...dark };

export const WithWarnings: Story = { args: { pedido: WARNED_PEDIDO } };
export const WithWarningsDark: Story = { ...WithWarnings, ...dark };

export const Returned: Story = { args: { pedido: RETURNED_PEDIDO, actions: null } };
export const ReturnedDark: Story = { ...Returned, ...dark };

export const Attended: Story = { args: { pedido: ATTENDED_PEDIDO, actions: null } };
export const AttendedDark: Story = { ...Attended, ...dark };

export const Conflict: Story = { args: { pedido: ATTENDED_PEDIDO, actions: null, banner: "El pedido P-0009 ya fue atendido." } };
export const ConflictDark: Story = { ...Conflict, ...dark };
