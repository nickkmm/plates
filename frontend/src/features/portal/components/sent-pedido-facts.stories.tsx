import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { STORY_DELIVERED, storySent } from "@/features/portal/story-providers";
import { SentPedidoFacts } from "./sent-pedido-facts";

const meta = {
  title: "Features/Portal/SentPedidoFacts",
  component: SentPedidoFacts,
  args: { pedido: storySent() },
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof SentPedidoFacts>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithoutOrder: Story = {};

export const WithOrder: Story = { args: { pedido: STORY_DELIVERED } };
