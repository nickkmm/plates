import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { createLine, type DraftLine } from "@/features/orders/draft-schema";
import { draftTotals } from "@/features/orders/totals";
import { OrderSummary } from "./order-summary";

const TARIFFS = new Map([["MOTO PARTICULAR", 35000]]);
const of = (lines: DraftLine[]) => ({ lines, tariffs: TARIFFS, totals: draftTotals(lines, TARIFFS) });
const line = (id: number, changes: Partial<DraftLine> = {}): DraftLine => ({ ...createLine(id), ...changes });

const meta = {
  title: "Features/Orders/OrderSummary",
  component: OrderSummary,
  args: {
    customer: "TRANSPORTES DEL VALLE S.A.S.", paymentMethod: "TRANSFERENCIA",
    ...of([line(1, { plate_number: "KWD91G" }), line(2, { line_type: "rango", plate_number: "KWD91G", plate_to: "KWD95G", quantity: "5" })]),
  },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof OrderSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Filled: Story = {};

export const Blank: Story = { args: { customer: "", paymentMethod: "", ...of([line(1)]) } };

export const WithoutPrice: Story = { args: of([line(1), line(2, { plate_type: "ORNAMENTAL" })]) };

export const NotCharged: Story = {
  args: of([line(1, { line_type: "placa_anulada", plate_number: "KWD91G" }), line(2, { line_type: "anulada_orden" })]),
};

export const ManyLines: Story = { args: of(Array.from({ length: 14 }, (_, index) => line(index, { plate_number: `KWD${index + 10}` }))) };
