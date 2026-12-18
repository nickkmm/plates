import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { toEditValues } from "@/features/orders/order-edit-schema";
import { withEditForm } from "./edit-story-form";
import { OrderEditPlates } from "./order-edit-plates";
import { FULL_ORDER } from "./story-fixtures";

// Every plate row of the edit form, with Agregar placa.
const meta = {
  title: "Features/Orders/OrderEditPlates",
  component: OrderEditPlates,
  args: { cities: ["PALMIRA", "BOGOTA"], tariffs: new Map([["CARRO PARTICULAR", 65000]]) },
} satisfies Meta<typeof OrderEditPlates>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Four saved plates, a reposición batch among them. */
export const ManyPlates: Story = { decorators: [withEditForm()] };
export const ManyPlatesDark: Story = { ...ManyPlates, globals: { theme: "dark" } };

/** Every plate removed: the order is kept without plates. */
export const NoPlates: Story = { decorators: [withEditForm({ values: { ...toEditValues(FULL_ORDER), lines: [] } })] };
