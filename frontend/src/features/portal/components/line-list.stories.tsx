import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { STORY_LINES, StoryProviders } from "@/features/portal/story-providers";
import { LineList } from "./line-list";

const meta = {
  title: "Features/Portal/LineList",
  component: LineList,
  args: { lines: STORY_LINES, onFailure: fn() },
  decorators: [(Story) => <StoryProviders><div className="max-w-[640px] rounded-lg border border-border bg-card"><Story /></div></StoryProviders>],
} satisfies Meta<typeof LineList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ManyLines: Story = {};

export const OneLine: Story = { args: { lines: STORY_LINES.slice(0, 1) } };
