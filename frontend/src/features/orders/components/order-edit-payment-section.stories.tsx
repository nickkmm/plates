import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { toEditValues } from "@/features/orders/order-edit-schema";
import { withEditForm } from "./edit-story-form";
import { OrderEditPaymentSection } from "./order-edit-payment-section";
import { FULL_ORDER, VOIDED_ORDER } from "./story-fixtures";

const meta = {
  title: "Features/Orders/OrderEditPaymentSection",
  component: OrderEditPaymentSection,
} satisfies Meta<typeof OrderEditPaymentSection>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

/** Prefilled from a saved order with every field filled in. */
export const Filled: Story = { decorators: [withEditForm()] };
export const FilledDark: Story = { ...Filled, ...dark };

/** An order with the optional fields blank. */
export const Blank: Story = {
  decorators: [
    withEditForm({
      values: {
        ...toEditValues(VOIDED_ORDER),
        receipt_type: "", receipt_number: "", payment_method: "", payment_date: "", tracking_number: "",
        client_order_number: "", delivery_date: "", dispatched_by: "", received_by: "", notes: "",
      },
    }),
  ],
};

export const WithErrors: Story = {
  decorators: [
    withEditForm({
      values: toEditValues(FULL_ORDER),
      errors: [["payment_method", "Elige una forma de pago de la lista."]],
    }),
  ],
};

export const Saving: Story = { decorators: [withEditForm({ saving: true })] };
