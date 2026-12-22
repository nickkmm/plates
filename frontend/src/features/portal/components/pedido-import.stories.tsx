import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StoryProviders } from "@/features/portal/story-providers";
import { PedidoImport } from "./pedido-import";

const meta = {
  title: "Features/Portal/PedidoImport",
  component: PedidoImport,
  args: { storedPlates: 0 },
  decorators: [(Story) => <StoryProviders><div className="max-w-[640px]"><Story /></div></StoryProviders>],
} satisfies Meta<typeof PedidoImport>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
