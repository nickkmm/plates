import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { draftOf } from "@/features/portal/schemas";
import { StoryProviders, storyLine } from "@/features/portal/story-providers";
import { EditLineForm } from "./edit-line-form";

const line = storyLine();

const meta = {
  title: "Features/Portal/EditLineForm",
  component: EditLineForm,
  args: { line, editing: { lineId: 1, stored: draftOf(line), draft: draftOf(line), touched: {}, serverErrors: {}, submitted: false }, onFailure: fn() },
  decorators: [(Story) => <StoryProviders><div className="max-w-[640px]"><Story /></div></StoryProviders>],
} satisfies Meta<typeof EditLineForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithError: Story = {
  args: {
    editing: { lineId: 1, stored: draftOf(line), draft: { ...draftOf(line), city: "" }, touched: { city: true }, serverErrors: {}, submitted: false },
  },
};
