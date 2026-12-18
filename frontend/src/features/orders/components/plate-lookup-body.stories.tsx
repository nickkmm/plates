import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { PlateLookup, PlateLookupOrder } from "@/features/orders/schemas";
import { PlateLookupBody } from "./plate-lookup-body";

function order(id: number, order_number: string, customer = "TRANSITOS SAS", production_status = "delivered"): PlateLookupOrder {
  return { id, order_number, order_date: "2026-12-01", customer, production_status };
}

const result = (items: PlateLookup[]) => ({ fileName: "pedido-4130.pdf", items });

const meta = {
  title: "Features/Orders/PlateLookupBody",
  component: PlateLookupBody,
  args: { reading: false, error: null, result: null, onFile: fn(), onOpenOrder: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-md rounded-lg border bg-card p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlateLookupBody>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Reading: Story = { args: { reading: true } };

export const Failed: Story = {
  args: { error: "No pudimos leer el archivo. Sube un PDF o un Excel (.xlsx)." },
};

export const ZeroPlates: Story = { args: { result: result([]) } };

export const OnePlateWithoutOrder: Story = { args: { result: result([{ plate_number: "KWD92G", orders: [] }]) } };

export const OnePlateInOneOrder: Story = {
  args: { result: result([{ plate_number: "ABC123", orders: [order(42, "4127")] }]) },
};

export const PlateInSeveralOrders: Story = {
  args: {
    result: result([
      {
        plate_number: "ABC123",
        orders: [order(42, "4127"), order(43, "4128", "MARIA LOPEZ", "ready"), order(44, "4135", "PEDRO PEREZ", "pending")],
      },
      { plate_number: "HMF922", orders: [] },
    ]),
  },
};

export const ManyPlates: Story = {
  args: {
    result: result(
      Array.from({ length: 24 }, (_, index) => ({
        plate_number: `ABC${String(100 + index)}`,
        orders: index % 3 === 0 ? [order(100 + index, String(4100 + index))] : [],
      })),
    ),
  },
};

export const LongCustomerName: Story = {
  args: {
    result: result([
      {
        plate_number: "ABC123",
        orders: [order(42, "4127", "SECRETARÍA DE TRÁNSITO Y TRANSPORTE DEL MUNICIPIO DE SANTIAGO DE CALI SEDE SUR")],
      },
    ]),
  },
};
