import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { OrderTimeline } from "./order-timeline";
import { dayFromToday } from "./story-fixtures";

const at = (days: number, time: string) => `${dayFromToday(days)}T${time}Z`;

const meta = {
  title: "Features/Production/OrderTimeline",
  component: OrderTimeline,
  decorators: [(Story) => <div className="max-w-md"><Story /></div>],
  args: { events: [] },
} satisfies Meta<typeof OrderTimeline>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Empty: Story = {};
export const EmptyDark: Story = { ...Empty, ...dark };

export const One: Story = {
  args: { events: [{ type: "advance", from_status: "pending", to_status: "in_progress", username: "ana", created_at: at(-1, "14:05:00") }] },
};
export const OneDark: Story = { ...One, ...dark };

export const ManyWithUndo: Story = {
  args: {
    events: [
      { type: "advance", from_status: "pending", to_status: "in_progress", username: "ana", created_at: at(-2, "13:00:00") },
      { type: "advance", from_status: "in_progress", to_status: "ready", username: "ana", created_at: at(-2, "18:30:00") },
      { type: "undo", from_status: "ready", to_status: "in_progress", username: null, created_at: at(-1, "15:10:00") },
      { type: "advance", from_status: "in_progress", to_status: "ready", username: "carlos", created_at: at(-1, "20:45:00") },
    ],
  },
};
export const ManyWithUndoDark: Story = { ...ManyWithUndo, ...dark };
