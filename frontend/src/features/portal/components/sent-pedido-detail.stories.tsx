import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { STORY_DELIVERED, STORY_RETURNED, StoryProviders, storySent } from "@/features/portal/story-providers";
import { SentPedidoDetail } from "./sent-pedido-detail";

const meta = {
  title: "Features/Portal/SentPedidoDetail",
  component: SentPedidoDetail,
  args: { pedido: storySent() },
  decorators: [(Story) => <StoryProviders><div className="max-w-[1080px]"><Story /></div></StoryProviders>],
} satisfies Meta<typeof SentPedidoDetail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PendingReview: Story = {};

export const Returned: Story = { args: { pedido: storySent(STORY_RETURNED) } };

export const ReturnedWithoutLines: Story = { args: { pedido: storySent({ ...STORY_RETURNED, lines: [] }) } };

export const Delivered: Story = { args: { pedido: STORY_DELIVERED } };
