import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SentPedidoSkeleton } from "./sent-pedido-skeleton";

const meta = {
  title: "Features/Portal/SentPedidoSkeleton",
  component: SentPedidoSkeleton,
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof SentPedidoSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = {};
