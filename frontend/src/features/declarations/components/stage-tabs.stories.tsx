import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { StageTabs } from "./stage-tabs";

const meta = {
  title: "Features/Declarations/StageTabs",
  component: StageTabs,
  args: {
    stage: "to_review",
    counts: { to_review: 3, awaiting_notarization: 1, ready: 12, attended: 240, rejected: 0, all: 256 },
    hrefFor: (stage) => `/declarations?stage=${stage}`,
    onSelect: fn(),
  },
} satisfies Meta<typeof StageTabs>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const ToReview: Story = {};
export const ToReviewDark: Story = { ...ToReview, ...dark };

export const All: Story = { args: { stage: "all" } };
export const AllDark: Story = { ...All, ...dark };

/** Before the first answer: no counts yet. */
export const Loading: Story = { args: { counts: undefined } };
export const LoadingDark: Story = { ...Loading, ...dark };

export const Narrow: Story = { decorators: [(Story) => <div className="max-w-[375px]"><Story /></div>] };
export const NarrowDark: Story = { ...Narrow, ...dark };
