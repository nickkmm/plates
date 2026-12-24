import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { STORY_LINES, storyLine } from "@/features/portal/story-providers";
import { SentLinesCard } from "./sent-lines-card";

const meta = {
  title: "Features/Portal/SentLinesCard",
  component: SentLinesCard,
  args: { lines: STORY_LINES },
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof SentLinesCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ManyLines: Story = {};

export const OneLine: Story = { args: { lines: [storyLine()] } };
