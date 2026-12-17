import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { OrderDetailSummary } from "./order-detail-summary";
import { storyDetail, storyPlate } from "./story-fixtures";

const meta = {
  title: "Features/Production/OrderDetailSummary",
  component: OrderDetailSummary,
  decorators: [(Story) => <div className="max-w-md"><Story /></div>],
  args: { order: storyDetail() },
} satisfies Meta<typeof OrderDetailSummary>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Default: Story = {};
export const DefaultDark: Story = { ...Default, ...dark };

export const MissingData: Story = {
  args: {
    order: storyDetail({ delivery_date: null, client_order_number: null, notes: null, received_by: null, status: "pending" }),
  },
};
export const MissingDataDark: Story = { ...MissingData, ...dark };

export const Voided: Story = {
  args: { order: storyDetail({ plates: [storyPlate(1, { is_voided: true })], status: "delivered" }) },
};
export const VoidedDark: Story = { ...Voided, ...dark };
