import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { createLine, type DraftLine, type LineType } from "@/features/orders/draft-schema";
import { withLineType } from "@/features/orders/line-rules";
import { ExistingOrdersWarning } from "./existing-orders-warning";
import { type LineField, PlateLineFields } from "./plate-line-fields";

const PLATE: DraftLine = { ...createLine(1), plate_number: "KWD91G" };
const NO_WARNING = { id: "story-warning", node: <ExistingOrdersWarning id="story-warning" orders={[]} linked /> };
const ofType = (type: LineType) => ({ line: withLineType(PLATE, type) });

const meta = {
  title: "Features/Orders/PlateLineFields",
  component: PlateLineFields,
  args: {
    line: PLATE, price: 35000, cities: ["CALI"], warning: NO_WARNING,
    idOf: (field) => `story-${field}`, errorOf: (() => undefined) as (field: LineField) => string | undefined,
    onLineType: fn(), onPlateType: fn(), onText: fn(), onCity: fn(), onPrice: fn(), onBlur: fn(),
  },
  decorators: [
    (Story) => (
      <div className="max-w-2xl">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlateLineFields>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SinglePlate: Story = {};

export const Range: Story = { args: { line: { ...PLATE, line_type: "rango", plate_to: "KWD95G", quantity: "5" } } };

export const Replacement: Story = { args: ofType("reposicion") };

export const VoidedOrder: Story = { args: ofType("anulada_orden") };

export const AnnulledPlate: Story = { args: ofType("placa_anulada") };

export const Sample: Story = { args: ofType("muestra") };

export const ExistingPlate: Story = {
  args: {
    warning: {
      id: "story-warning",
      node: <ExistingOrdersWarning id="story-warning" orders={[{ id: 1, order_number: "4127" }]} linked repeated />,
    },
  },
};

export const WithErrors: Story = {
  args: {
    line: { ...PLATE, city: "", quantity: "" },
    errorOf: (field) =>
      field === "city" ? "Elige la ciudad." : field === "quantity" ? "Escribe un número entero, desde 0." : undefined,
  },
};

export const Saving: Story = { args: { disabled: true } };
