import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { CUSTOMER_TYPES } from "../schemas";
import { SelectField } from "./select-field";

const meta = {
  title: "Features/Customers/SelectField",
  component: SelectField,
  args: { label: "Tipo de cliente", options: CUSTOMER_TYPES, value: "CLIENTE", onChange: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-xs">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SelectField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Selected: Story = {};

export const Undefined: Story = { name: "Sin definir", args: { value: "" } };

export const WithError: Story = { args: { error: "El tipo de cliente no es válido." } };

export const Disabled: Story = { args: { label: "Propietario/Poseedor", value: "", disabled: true } };
