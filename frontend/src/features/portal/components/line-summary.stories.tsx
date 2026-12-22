import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { storyLine } from "@/features/portal/story-providers";
import { LineSummary } from "./line-summary";

const meta = {
  title: "Features/Portal/LineSummary",
  component: LineSummary,
  args: { line: storyLine() },
} satisfies Meta<typeof LineSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Plate: Story = {};

export const Range: Story = {
  args: { line: storyLine({ line_type: "rango", plate_type: "REMOLQUE", plate_number: "R12345", plate_to: "R12353", quantity: 9 }) },
};

export const Warning: Story = {
  args: { line: storyLine({ warnings: ["Ya la enviaste en el P-0231"] }) },
};
