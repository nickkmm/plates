import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PedidoImport } from "@/features/portal/components/pedido-import";
import { STORY_LINES, StoryProviders } from "@/features/portal/story-providers";
import { PedidoColumns } from "./pedido-columns";

const meta = {
  title: "Features/Portal/PedidoColumns",
  component: PedidoColumns,
  args: { lines: STORY_LINES, sendLabel: "Reenviar a INGSE", onSend: fn() },
  decorators: [(Story) => <StoryProviders><div className="max-w-[1080px]"><Story /></div></StoryProviders>],
} satisfies Meta<typeof PedidoColumns>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithoutImport: Story = {};

export const WithImport: Story = { args: { importer: <PedidoImport storedPlates={0} />, sendLabel: "Enviar a INGSE" } };
