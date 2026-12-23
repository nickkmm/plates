import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { STORY_CASES } from "./case-story-fixtures";
import { ReviewList } from "./review-list";
import { LONG_CUSTOMER, storyDuplicate } from "./story-fixtures";

const meta = {
  title: "Features/Duplicates/ReviewList",
  component: ReviewList,
  args: {
    plates: [storyDuplicate(1), storyDuplicate(4, { plate_number: null, order: { ...storyDuplicate(4).order, customer: LONG_CUSTOMER } })],
    cases: STORY_CASES,
    openPlate: null,
    openCase: STORY_CASES[1].key,
    onSelectPlate: fn(),
    onOpenPlate: fn(),
    onSelectCase: fn(),
    onOpenCase: fn(),
  },
  decorators: [(Story) => <div className="max-w-96"><Story /></div>],
} satisfies Meta<typeof ReviewList>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Mixed: Story = {};
export const MixedDark: Story = { ...Mixed, ...dark };

export const OnlyPlates: Story = { args: { cases: [], openPlate: 1, openCase: null } };
export const OnlyPlatesDark: Story = { ...OnlyPlates, ...dark };

export const OneCase: Story = { args: { plates: [], cases: [STORY_CASES[0]], openCase: null } };
export const OneCaseDark: Story = { ...OneCase, ...dark };
