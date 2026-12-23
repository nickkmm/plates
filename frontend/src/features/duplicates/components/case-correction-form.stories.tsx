import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ApiError } from "@/lib/api/errors";
import { CaseCorrectionForm } from "./case-correction-form";

const meta = {
  title: "Features/Duplicates/CaseCorrectionForm",
  component: CaseCorrectionForm,
  args: { fields: ["order_number"], initial: {}, cities: ["PALMIRA", "CALI"], onSubmit: fn(), onCancel: fn(), error: null, saving: false },
  decorators: [(Story) => <div className="max-w-lg"><Story /></div>],
} satisfies Meta<typeof CaseCorrectionForm>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const OrderNumber: Story = {};
export const OrderNumberDark: Story = { ...OrderNumber, ...dark };

export const Quantity: Story = { args: { fields: ["quantity", "city"], initial: { quantity: "1" } } };
export const QuantityDark: Story = { ...Quantity, ...dark };

export const Phone: Story = { args: { fields: ["phone"], initial: { phone: "30012" } } };
export const PhoneDark: Story = { ...Phone, ...dark };

export const FieldError: Story = { args: { error: new ApiError(400, "invalid_fields", "Revisa los campos.", { order_number: "El N.º 6900 ya es de otro pedido." }) } };
export const FieldErrorDark: Story = { ...FieldError, ...dark };

export const Saving: Story = { args: { saving: true } };
export const SavingDark: Story = { ...Saving, ...dark };
