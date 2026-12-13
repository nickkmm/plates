import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { CustomerFilters } from "./customer-filters";

const meta = {
  title: "Features/Customers/CustomerFilters",
  component: CustomerFilters,
  args: { search: "", type: "", onSearchChange: fn(), onTypeChange: fn(), onClear: fn() },
} satisfies Meta<typeof CustomerFilters>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Filtered: Story = { args: { search: "lopez", type: "CLIENTE" } };
