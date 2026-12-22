import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { createRef } from "react";
import { fn } from "storybook/test";
import type { EditLineHandle } from "@/features/portal/components/edit-line-form";
import { STORY_LINES, StoryProviders } from "@/features/portal/story-providers";
import { PedidoPanel } from "./pedido-panel";

const meta = {
  title: "Features/Portal/PedidoPanel",
  component: PedidoPanel,
  args: { lines: STORY_LINES, editingRef: createRef<EditLineHandle>(), onSend: fn() },
  decorators: [(Story) => <StoryProviders><div className="max-w-[420px]"><Story /></div></StoryProviders>],
} satisfies Meta<typeof PedidoPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithLines: Story = {};

export const Empty: Story = { args: { lines: [] } };
