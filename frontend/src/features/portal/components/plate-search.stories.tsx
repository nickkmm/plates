import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PlateSearch } from "./plate-search";

const meta = {
  title: "Features/Portal/PlateSearch",
  component: PlateSearch,
  args: { plate: "", onSearch: fn() },
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof PlateSearch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Searched: Story = { args: { plate: "ABC123" } };
