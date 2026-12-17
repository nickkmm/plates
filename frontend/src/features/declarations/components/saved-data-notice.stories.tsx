import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { SavedDataNotice } from "./saved-data-notice";

const meta = {
  title: "Features/Declarations/SavedDataNotice",
  component: SavedDataNotice,
  args: { onErase: fn() },
} satisfies Meta<typeof SavedDataNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
