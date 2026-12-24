import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SentListSkeleton } from "./sent-list-skeleton";

const meta = {
  title: "Features/Portal/SentListSkeleton",
  component: SentListSkeleton,
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof SentListSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = {};
