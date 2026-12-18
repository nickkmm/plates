import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { MatchSwitcher } from "./match-switcher";

const meta = {
  title: "Features/Duplicates/MatchSwitcher",
  component: MatchSwitcher,
  args: { index: 0, total: 3, onChange: fn() },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
} satisfies Meta<typeof MatchSwitcher>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const First: Story = {};
export const FirstDark: Story = { ...First, ...dark };

export const Last: Story = { args: { index: 2 } };
export const LastDark: Story = { ...Last, ...dark };
