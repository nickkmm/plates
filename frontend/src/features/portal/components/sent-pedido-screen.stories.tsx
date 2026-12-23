import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { STORY_DELIVERED, STORY_RETURNED, StoryProviders, storySent } from "@/features/portal/story-providers";
import { SentPedidoScreen } from "./sent-pedido-screen";

const SENT = [STORY_DELIVERED, storySent(STORY_RETURNED)];

const meta = {
  title: "Features/Portal/SentPedidoScreen",
  component: SentPedidoScreen,
  args: { pedidoId: STORY_DELIVERED.id },
  decorators: [(Story) => <StoryProviders sent={SENT}><Story /></StoryProviders>],
} satisfies Meta<typeof SentPedidoScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Delivered: Story = {};

export const Returned: Story = { args: { pedidoId: STORY_RETURNED.id } };
