import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { LoadFailed } from "./load-failed";

const meta = {
  title: "Features/Portal/LoadFailed",
  component: LoadFailed,
  args: { message: "No pudimos cargar tus pedidos. Revisa tu conexión e inténtalo de nuevo.", onRetry: fn() },
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof LoadFailed>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
