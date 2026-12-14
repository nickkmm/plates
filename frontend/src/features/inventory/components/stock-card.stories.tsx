import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StockCard } from "./stock-card";

const meta = {
  title: "Features/Inventory/StockCard",
  component: StockCard,
  decorators: [
    (Story) => (
      <div className="max-w-xs">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StockCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Positive: Story = {
  args: { material: { category: "CARRO PARTICULAR", prepared: 160, consumed: 152, available: 8, wasted: 3 } },
};

export const ZeroPrepared: Story = {
  args: { material: { category: "PÚBLICO", prepared: 0, consumed: 0, available: 0, wasted: 0 } },
};

export const Negative: Story = {
  args: { material: { category: "MOTO PARTICULAR", prepared: 0, consumed: 6, available: -6, wasted: 1 } },
};

export const OverOneHundredPercent: Story = {
  name: "Over 100 %",
  args: { material: { category: "CARRO PARTICULAR", prepared: 100, consumed: 130, available: -30, wasted: 12 } },
};
