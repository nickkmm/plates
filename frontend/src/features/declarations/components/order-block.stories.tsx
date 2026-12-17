import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { OrderBlock } from "./order-block";
import { APPROVED } from "./story-fixtures";

const meta = {
  title: "Features/Declarations/OrderBlock",
  component: OrderBlock,
  args: { declaration: APPROVED },
  decorators: [(Story) => <div className="max-w-2xl"><Story /></div>],
} satisfies Meta<typeof OrderBlock>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Ready: Story = {};
export const ReadyDark: Story = { ...Ready, ...dark };

export const AwaitingNotarization: Story = { args: { declaration: { ...APPROVED, stage: "awaiting_notarization" } } };
export const AwaitingNotarizationDark: Story = { ...AwaitingNotarization, ...dark };

export const Attended: Story = {
  args: { declaration: { ...APPROVED, stage: "attended", attended_order: { id: 77, order_number: "8123", production_status: "in_progress" } } },
};
export const AttendedDark: Story = { ...Attended, ...dark };
