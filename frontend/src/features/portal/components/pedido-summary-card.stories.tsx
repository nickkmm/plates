import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { STORY_DELIVERED, storySent } from "@/features/portal/story-providers";
import { PedidoSummaryCard } from "./pedido-summary-card";

const meta = {
  title: "Features/Portal/PedidoSummaryCard",
  component: PedidoSummaryCard,
  args: { pedido: storySent() },
  decorators: [(Story) => <div className="max-w-[1080px]"><Story /></div>],
} satisfies Meta<typeof PedidoSummaryCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PendingReview: Story = {};

export const Delivered: Story = { args: { pedido: STORY_DELIVERED } };
