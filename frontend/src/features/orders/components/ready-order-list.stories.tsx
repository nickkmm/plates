import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { ProductionOrderSummary } from "@/features/production";
import { ReadyOrderList } from "./ready-order-list";

function order(id: number, order_number: string, plates: ProductionOrderSummary["plates"]): ProductionOrderSummary {
  return {
    id, order_number, customer: "MARIA LOPEZ", plates, delivery_date: null, has_declaration: false,
    status: "ready", status_changed_at: "2026-09-04T10:00:00Z",
  };
}

const ONE = order(1, "4127", [{ plate_number: "KWD91G", plate_type: "MOTO PARTICULAR" }]);

const meta = {
  title: "Features/Orders/ReadyOrderList",
  component: ReadyOrderList,
  args: { orders: [ONE], loading: false, error: false, onRetry: fn(), onDeliver: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-sm rounded-lg border bg-card p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ReadyOrderList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loading: Story = { args: { orders: undefined, loading: true } };

export const Failed: Story = { args: { orders: undefined, error: true } };

export const OneOrder: Story = {};

export const SeveralOrders: Story = {
  args: {
    orders: [
      ONE,
      order(2, "4130", [{ plate_number: "HMF922", plate_type: "CARRO PARTICULAR" }]),
      order(3, "4133", [
        { plate_number: "ABC12D", plate_type: "MOTO PARTICULAR" },
        { plate_number: "XYZ987", plate_type: "CARRO PÚBLICO" },
      ]),
    ],
  },
};

export const ManyPlates: Story = {
  args: {
    orders: [
      order(4, "4140", [
        { plate_number: "AAA111", plate_type: "CARRO PARTICULAR" },
        { plate_number: "BBB222", plate_type: "CARRO PARTICULAR" },
        { plate_number: "CCC333", plate_type: "CARRO PARTICULAR" },
        { plate_number: "DDD444", plate_type: "CARRO PARTICULAR" },
        { plate_number: "EEE555", plate_type: "CARRO PARTICULAR" },
      ]),
    ],
  },
};

export const PlateWithoutNumber: Story = {
  args: { orders: [order(5, "4141", [{ plate_number: null, plate_type: "ORNAMENTAL" }])] },
};

export const LongOrderNumber: Story = {
  args: {
    orders: [order(6, "PEDIDO-ESPECIAL-2026-000000123456789", [{ plate_number: "KWD91G", plate_type: "MOTO PARTICULAR" }])],
  },
};
