import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { OrnamentalCard } from "./ornamental-card";

const meta = {
  title: "Features/Inventory/OrnamentalCard",
  component: OrnamentalCard,
  decorators: [
    (Story) => (
      <div className="max-w-xs">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof OrnamentalCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const None: Story = { args: { count: 0 } };

export const One: Story = { args: { count: 1 } };

export const Many: Story = { args: { count: 248 } };
