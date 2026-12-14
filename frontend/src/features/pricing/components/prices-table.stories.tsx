import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { PlateTypePrice } from "../schemas";
import { PricesTable } from "./prices-table";

const UPDATED = { updated_at: "2026-12-10T15:42:00Z", updated_by: "admin" };
const EMPTY = { unit_price: null, updated_at: null, updated_by: null };

// PLATE_TYPES in app/shared/normalize.py, in its order.
const PRICED: PlateTypePrice[] = [
  { plate_type: "MOTO PARTICULAR", unit_price: 65000, ...UPDATED },
  { plate_type: "CARRO PARTICULAR", unit_price: 95000, ...UPDATED },
  { plate_type: "MOTO CARRO PARTICULAR", unit_price: 80000, ...UPDATED },
  { plate_type: "MOTO CARRO PÚBLICO", unit_price: 82000, ...UPDATED },
  { plate_type: "CARRO PÚBLICO", unit_price: 98000, ...UPDATED },
  { plate_type: "REMOLQUE", unit_price: 1250000, ...UPDATED },
  { plate_type: "ORNAMENTAL", unit_price: 45000, ...UPDATED },
];

const SOME_UNPRICED: PlateTypePrice[] = PRICED.map((row, index) =>
  index % 3 === 1 ? { plate_type: row.plate_type, ...EMPTY } : row,
);

const meta = {
  title: "Features/Pricing/PricesTable",
  component: PricesTable,
  args: { prices: PRICED, onEdit: fn(), onSave: fn(), onCancel: fn(), onInput: fn(), onRetry: fn() },
} satisfies Meta<typeof PricesTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {};

export const SinTarifa: Story = { name: "Sin tarifa", args: { prices: SOME_UNPRICED } };

export const NothingPriced: Story = { args: { prices: PRICED.map((row) => ({ plate_type: row.plate_type, ...EMPTY })) } };

export const Editing: Story = { args: { editing: "MOTO PARTICULAR" } };

export const Saving: Story = { args: { editing: "MOTO PARTICULAR", saving: true } };

export const FieldError: Story = {
  args: { editing: "MOTO PARTICULAR", fieldError: "El precio tiene que ser mayor que cero." },
};

export const Loading: Story = { args: { prices: [], loading: true } };

export const LoadError: Story = {
  args: {
    prices: [],
    error: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
  },
};
