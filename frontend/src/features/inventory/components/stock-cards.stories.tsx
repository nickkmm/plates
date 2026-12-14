import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StockCards } from "./stock-cards";

const meta = {
  title: "Features/Inventory/StockCards",
  component: StockCards,
  args: {
    items: [
      { category: "CARRO PARTICULAR", prepared: 160, consumed: 152, available: 8, wasted: 3 },
      { category: "MOTO PARTICULAR", prepared: 0, consumed: 6, available: -6, wasted: 1 },
      { category: "PÚBLICO", prepared: 40, consumed: 12, available: 28, wasted: 0 },
    ],
    ornamentalCount: 17,
  },
} satisfies Meta<typeof StockCards>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Loading: Story = { args: { loading: true } };
