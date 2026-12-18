import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { DuplicateListSkeleton } from "./duplicate-list-skeleton";

const meta = {
  title: "Features/Duplicates/DuplicateListSkeleton",
  component: DuplicateListSkeleton,
  decorators: [(Story) => <div className="max-w-96"><Story /></div>],
} satisfies Meta<typeof DuplicateListSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Loading: Story = {};
export const LoadingDark: Story = { ...Loading, ...dark };
