import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { STORY_DELIVERED, STORY_RETURNED, storySent } from "@/features/portal/story-providers";
import { SentPedidoList } from "./sent-pedido-list";

const meta = {
  title: "Features/Portal/SentPedidoList",
  component: SentPedidoList,
  args: { pedidos: [storySent(), STORY_RETURNED, STORY_DELIVERED] },
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof SentPedidoList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Many: Story = {};

export const One: Story = { args: { pedidos: [storySent()] } };
