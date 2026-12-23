import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PedidoHeader } from "./pedido-header";

const meta = {
  title: "Features/CustomerPedidos/PedidoHeader",
  component: PedidoHeader,
  args: { number: "P-0007", state: "to_attend" },
} satisfies Meta<typeof PedidoHeader>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const ToAttend: Story = {};
export const ToAttendDark: Story = { ...ToAttend, ...dark };

export const Returned: Story = { args: { state: "returned" } };
export const ReturnedDark: Story = { ...Returned, ...dark };

export const Attended: Story = { args: { state: "attended" } };
export const AttendedDark: Story = { ...Attended, ...dark };
