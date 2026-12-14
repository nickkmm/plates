import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import type { BlankPreparation } from "../schemas";
import { BlankPreparationsTable } from "./blank-preparations-table";

const ROW: BlankPreparation = {
  id: 1,
  prep_date: "2026-12-10",
  category: "CARRO PARTICULAR",
  quantity: 250,
  prepared_by: "GILMER",
  created_at: "2026-12-10T15:42:00",
};

const MANY: BlankPreparation[] = Array.from({ length: 20 }, (_, index) => ({
  ...ROW,
  id: 20 - index,
  category: ["CARRO PARTICULAR", "MOTO PARTICULAR", "PÚBLICO"][index % 3]!,
  quantity: 50 + index * 10,
  prep_date: index % 4 === 3 ? null : ROW.prep_date,
  prepared_by: index % 5 === 4 ? null : ROW.prepared_by,
}));

const meta = {
  title: "Features/Inventory/BlankPreparationsTable",
  component: BlankPreparationsTable,
  args: { preparations: [ROW], onRetry: fn(), onRegister: fn() },
} satisfies Meta<typeof BlankPreparationsTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { args: { preparations: [] } };

export const One: Story = {};

export const Many: Story = { args: { preparations: MANY } };

export const LongName: Story = {
  args: { preparations: [{ ...ROW, prepared_by: "MARIA FERNANDA DE LOS ANGELES RODRIGUEZ BUSTAMANTE DEL VALLE" }] },
};

export const Loading: Story = { args: { preparations: [], loading: true } };

export const LoadError: Story = {
  args: {
    preparations: [],
    error: "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
  },
};
