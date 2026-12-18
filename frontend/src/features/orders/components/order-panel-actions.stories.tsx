import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { OrderPanelActions } from "./order-panel-actions";

// The read-mode footer of the order panel, at the panel's width.
const meta = {
  title: "Features/Orders/OrderPanelActions",
  component: OrderPanelActions,
  decorators: [
    (Story) => (
      <div className="max-w-md rounded-lg border bg-background p-4">
        <Story />
      </div>
    ),
  ],
  args: { canEdit: true, canDeliver: true, canDelete: true, onEdit: fn(), onDeliver: fn(), onDelete: fn() },
} satisfies Meta<typeof OrderPanelActions>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

/** Every permission, on an order ready to be delivered. */
export const EveryAction: Story = {};
export const EveryActionDark: Story = { ...EveryAction, ...dark };

/** Not ready to deliver, or without production.deliver. */
export const EditAndDelete: Story = { args: { canDeliver: false } };

/** The point of sale: orders.capture only. */
export const EditOnly: Story = { args: { canDeliver: false, canDelete: false } };

export const DeleteOnly: Story = { args: { canEdit: false, canDeliver: false } };

/** At 375 px the actions wrap instead of scrolling sideways. */
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div className="w-[343px]">
        <Story />
      </div>
    ),
  ],
};
