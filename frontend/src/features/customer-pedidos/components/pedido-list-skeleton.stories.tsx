import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PedidoListSkeleton } from "./pedido-list-skeleton";

const meta = {
  title: "Features/CustomerPedidos/PedidoListSkeleton",
  component: PedidoListSkeleton,
  decorators: [(Story) => <div className="max-w-96"><Story /></div>],
} satisfies Meta<typeof PedidoListSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Loading: Story = {};
export const LoadingDark: Story = { ...Loading, ...dark };
