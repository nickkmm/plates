import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { STORY_DELIVERED, STORY_RETURNED, storySent, storyState } from "@/features/portal/story-providers";
import { PedidoProgress } from "./pedido-progress";

const meta = {
  title: "Features/Portal/PedidoProgress",
  component: PedidoProgress,
  args: { pedido: storySent() },
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof PedidoProgress>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PendingReview: Story = {};

export const Returned: Story = { args: { pedido: STORY_RETURNED } };

export const InProduction: Story = { args: { pedido: storySent({ state: storyState("in_production", "En producción") }) } };

export const DeliveredWithName: Story = { args: { pedido: STORY_DELIVERED } };

export const DeliveredWithoutName: Story = { args: { pedido: storySent({ state: storyState("delivered", "Entregado") }) } };
