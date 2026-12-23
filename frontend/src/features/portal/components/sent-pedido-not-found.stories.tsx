import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SentPedidoNotFound } from "./sent-pedido-not-found";

const meta = {
  title: "Features/Portal/SentPedidoNotFound",
  component: SentPedidoNotFound,
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof SentPedidoNotFound>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
