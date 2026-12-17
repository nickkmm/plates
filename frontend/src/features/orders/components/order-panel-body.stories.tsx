import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { FULL_ORDER, LEGACY_DELIVERY_ORDER, NO_CUSTOMER_ORDER, VOIDED_ORDER } from "./story-fixtures";
import { OrderPanelBody } from "./order-panel-body";

// The body of the order's side panel, framed at the panel's width.
const meta = {
  title: "Features/Orders/OrderPanelBody",
  component: OrderPanelBody,
  decorators: [
    (Story) => (
      <div className="max-w-sm rounded-lg border bg-background p-4">
        <Story />
      </div>
    ),
  ],
  args: {
    order: FULL_ORDER,
    notFound: false,
    error: null,
    onRetry: fn(),
    onClose: fn(),
    canViewProduction: true,
    canReviewDeclarations: true,
  },
} satisfies Meta<typeof OrderPanelBody>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Delivered with a signature, every section filled in. */
export const FullOrder: Story = {};

export const Voided: Story = { args: { order: VOIDED_ORDER } };

export const NoCustomer: Story = { args: { order: NO_CUSTOMER_ORDER } };

export const LegacyDelivery: Story = { args: { order: LEGACY_DELIVERY_ORDER, canReviewDeclarations: false } };

export const SignedDelivery: Story = { args: { order: FULL_ORDER, canViewProduction: false } };

export const NoEvents: Story = { args: { order: { ...FULL_ORDER, events: [], delivery: null, production_status: "pending" } } };

export const Loading: Story = { args: { order: undefined } };

export const NotFound: Story = { args: { order: undefined, notFound: true } };

export const ErrorState: Story = {
  name: "Error",
  args: { order: undefined, error: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo." },
};
