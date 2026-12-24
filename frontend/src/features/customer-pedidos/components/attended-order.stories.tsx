import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AttendedOrder } from "./attended-order";

const meta = {
  title: "Features/CustomerPedidos/AttendedOrder",
  component: AttendedOrder,
  args: { order: { id: 61, order_number: "4201" }, linked: true },
} satisfies Meta<typeof AttendedOrder>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Linked: Story = {};
export const LinkedDark: Story = { ...Linked, ...dark };

export const PlainText: Story = { args: { linked: false } };
export const PlainTextDark: Story = { ...PlainText, ...dark };
