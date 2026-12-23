import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { TypeFilter } from "./type-filter";

const meta = {
  title: "Features/Duplicates/TypeFilter",
  component: TypeFilter,
  args: { value: null, counts: { duplicate: 4, repeated_order_number: 13, unknown_city: 6 }, onChange: fn() },
  decorators: [(Story) => <div className="max-w-96"><Story /></div>],
} satisfies Meta<typeof TypeFilter>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const All: Story = {};
export const AllDark: Story = { ...All, ...dark };

export const Chosen: Story = { args: { value: "repeated_order_number" } };
export const ChosenDark: Story = { ...Chosen, ...dark };
