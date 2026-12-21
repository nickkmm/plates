import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { SubmitBar } from "./submit-bar";

const meta = {
  title: "Features/Portal/SubmitBar",
  component: SubmitBar,
  args: { count: 11, onSend: fn() },
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof SubmitBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {};

export const OnePlate: Story = { args: { count: 1 } };

export const Empty: Story = { args: { count: 0 } };

export const MissingPlates: Story = { args: { count: 0, missing: true } };
