import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "@/components/ui/button";
import { PedidoActions } from "./pedido-actions";

const meta = {
  title: "Features/CustomerPedidos/PedidoActions",
  component: PedidoActions,
  args: { pedidoId: 7, canCapture: true, children: <Button variant="ghost">Devolver para corregir</Button> },
} satisfies Meta<typeof PedidoActions>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Capture: Story = {};
export const CaptureDark: Story = { ...Capture, ...dark };

export const ReviewOnly: Story = { args: { canCapture: false } };
export const ReviewOnlyDark: Story = { ...ReviewOnly, ...dark };
