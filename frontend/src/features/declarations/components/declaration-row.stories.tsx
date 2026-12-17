import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { DeclarationRow } from "./declaration-row";
import { ATTENDED_SUMMARY, MANY_CARDS_SUMMARY, storySummary } from "./story-fixtures";

const meta = {
  title: "Features/Declarations/DeclarationRow",
  component: DeclarationRow,
  args: { declaration: storySummary(12), selected: false, onSelect: fn(), onOpen: fn() },
  decorators: [(Story) => <div className="max-w-96"><Story /></div>],
} satisfies Meta<typeof DeclarationRow>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Pending: Story = {};
export const PendingDark: Story = { ...Pending, ...dark };

export const Selected: Story = { args: { selected: true } };
export const SelectedDark: Story = { ...Selected, ...dark };

/** Three cards, a loss, two flags and a long declarant. */
export const ManyCards: Story = { args: { declaration: MANY_CARDS_SUMMARY } };
export const ManyCardsDark: Story = { ...ManyCards, ...dark };

export const Attended: Story = { args: { declaration: ATTENDED_SUMMARY } };
export const AttendedDark: Story = { ...Attended, ...dark };
