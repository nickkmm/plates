import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { RangeTotal } from "./range-total";

const meta = {
  title: "Features/Portal/RangeTotal",
  component: RangeTotal,
  args: { id: "story", quantity: "20" },
} satisfies Meta<typeof RangeTotal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Counted: Story = {};

export const Incomplete: Story = { args: { quantity: "" } };

export const WithError: Story = { args: { error: "La cantidad no coincide con el rango." } };
