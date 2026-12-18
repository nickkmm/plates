import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { newLine, type OrderEditValues, toEditValues } from "@/features/orders/order-edit-schema";
import { withEditForm } from "./edit-story-form";
import { OrderEditPlateRow } from "./order-edit-plate-row";
import { FULL_ORDER, orderPlate } from "./story-fixtures";

const TARIFFS = new Map([
  ["CARRO PARTICULAR", 65000],
  ["MOTO PARTICULAR", 50000],
]);

function valuesWith(...lines: OrderEditValues["lines"]): OrderEditValues {
  return { ...toEditValues(FULL_ORDER), lines };
}

const [saved] = toEditValues({ ...FULL_ORDER, plates: [orderPlate(1)] }).lines;
const [batch] = toEditValues({
  ...FULL_ORDER,
  plates: [orderPlate(4, { plate_number: null, quantity: 3, is_batch_replacement: true, reason: "PÉRDIDA" })],
}).lines;
const [withCard] = toEditValues({ ...FULL_ORDER, plates: [orderPlate(5, { card_transit_license: "10012345678" })] }).lines;

// One plate row of the order edit form.
const meta = {
  title: "Features/Orders/OrderEditPlateRow",
  component: OrderEditPlateRow,
  args: { index: 0, cities: ["PALMIRA", "BOGOTA", "CALI"], tariffs: TARIFFS, onRemove: fn(), onSplit: fn() },
} satisfies Meta<typeof OrderEditPlateRow>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

/** A saved plate: its Valor is text, never a field. */
export const Saved: Story = { decorators: [withEditForm({ inList: true, values: valuesWith(saved) })] };
export const SavedDark: Story = { ...Saved, ...dark };

/** A new plate with its type chosen: Valor took the tariff and stays editable. */
export const New: Story = {
  decorators: [withEditForm({ inList: true, values: valuesWith(newLine({ plate_type: "MOTO PARTICULAR", unit_price: 50000 })) })],
};
export const NewDark: Story = { ...New, ...dark };

/** A new plate before its type is chosen. */
export const NewBlank: Story = { decorators: [withEditForm({ inList: true, values: valuesWith(newLine()) })] };

/** A saved reposición batch of 3 offers Separar en 3 placas. */
export const Batch: Story = { decorators: [withEditForm({ inList: true, values: valuesWith(batch) })] };

/** A plate linked to an ownership card shows its licence under the number. */
export const WithCard: Story = { decorators: [withEditForm({ inList: true, values: valuesWith(withCard) })] };

/** A refused save leaves its messages under the fields. */
export const WithErrors: Story = {
  decorators: [
    withEditForm({
      inList: true,
      values: valuesWith({ ...saved, plate_number: "123456", quantity: "-1" }),
      errors: [
        ["lines.0.plate_number", "La placa '123456' no tiene el formato de CARRO PARTICULAR: 3 letras y 3 números (ej. HMF922)."],
        ["lines.0.quantity", "Escribe un número entero de 0 a 100.000."],
      ],
    }),
  ],
};
export const WithErrorsDark: Story = { ...WithErrors, ...dark };

export const Saving: Story = { decorators: [withEditForm({ inList: true, values: valuesWith(saved), saving: true })] };
