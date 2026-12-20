import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { StoryProviders, storyLine } from "@/features/portal/story-providers";
import { LineRow } from "./line-row";

const meta = {
  title: "Features/Portal/LineRow",
  component: LineRow,
  args: { line: storyLine(), onFailure: fn() },
  decorators: [(Story) => <StoryProviders><ul className="max-w-[640px] rounded-lg border border-border bg-card"><Story /></ul></StoryProviders>],
} satisfies Meta<typeof LineRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Range: Story = {
  args: { line: storyLine({ line_type: "rango", plate_type: "REMOLQUE", plate_number: "R12345", plate_to: "R12353", quantity: 9 }) },
};
