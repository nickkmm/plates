import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { EditorSkeleton } from "./editor-skeleton";

const meta = {
  title: "Features/Portal/EditorSkeleton",
  component: EditorSkeleton,
  decorators: [(Story) => <div className="max-w-[640px]"><Story /></div>],
} satisfies Meta<typeof EditorSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
