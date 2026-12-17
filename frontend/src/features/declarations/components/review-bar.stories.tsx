import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ReviewBar } from "./review-bar";

const meta = {
  title: "Features/Declarations/ReviewBar",
  component: ReviewBar,
  args: {
    declarationId: 12,
    note: "",
    onNoteChange: fn(),
    onApprove: fn(),
    rejectOpen: false,
    onRejectOpenChange: fn(),
    onReject: fn(),
    saving: false,
  },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
} satisfies Meta<typeof ReviewBar>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Ready: Story = {};
export const ReadyDark: Story = { ...Ready, ...dark };

export const WithNote: Story = { args: { note: "Revisada con la tarjeta original en mostrador." } };
export const WithNoteDark: Story = { ...WithNote, ...dark };

/** A review is being saved: both buttons wait. */
export const Saving: Story = { args: { saving: true } };
export const SavingDark: Story = { ...Saving, ...dark };
