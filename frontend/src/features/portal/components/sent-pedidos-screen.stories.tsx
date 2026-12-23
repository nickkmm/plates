import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { STORY_DELIVERED, STORY_RETURNED, StoryProviders, storySent } from "@/features/portal/story-providers";
import { SentPedidosScreen } from "./sent-pedidos-screen";

const meta = {
  title: "Features/Portal/SentPedidosScreen",
  component: SentPedidosScreen,
  decorators: [(Story) => <NuqsTestingAdapter hasMemory><Story /></NuqsTestingAdapter>],
} satisfies Meta<typeof SentPedidosScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithPedidos: Story = {
  decorators: [
    (Story) => <StoryProviders sent={[storySent(), storySent(STORY_RETURNED), STORY_DELIVERED]}><Story /></StoryProviders>,
  ],
};

export const NothingSent: Story = {
  decorators: [(Story) => <StoryProviders><Story /></StoryProviders>],
};
