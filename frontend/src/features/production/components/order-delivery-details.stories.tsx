import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { OrderDeliveryDetails } from "./order-delivery-details";
import { dayFromToday } from "./story-fixtures";

const meta = {
  title: "Features/Production/OrderDeliveryDetails",
  component: OrderDeliveryDetails,
  decorators: [(Story) => <div className="max-w-md"><Story /></div>],
  args: {
    orderId: 7,
    delivery: {
      legacy: false,
      received_by_name: "JUAN PEREZ",
      received_by_document: "1032456789",
      delivered_at: `${dayFromToday(0)}T15:20:00Z`,
      delivered_by: "ana",
      has_signature: true,
    },
  },
} satisfies Meta<typeof OrderDeliveryDetails>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Signed: Story = {};
export const SignedDark: Story = { ...Signed, ...dark };

export const Legacy: Story = {
  args: {
    delivery: { legacy: true, received_by_name: null, received_by_document: null, delivered_at: null, delivered_by: null, has_signature: false },
  },
};
export const LegacyDark: Story = { ...Legacy, ...dark };
