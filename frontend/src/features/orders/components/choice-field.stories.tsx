import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ChoiceField } from "./choice-field";

const meta = {
  title: "Features/Orders/ChoiceField",
  component: ChoiceField,
  args: {
    id: "story-choice", label: "Forma de pago", options: ["EFECTIVO", "TRANSFERENCIA", "CRÉDITO", "OTROS"], value: "", onChange: fn(),
  },
  decorators: [
    (Story) => (
      <div className="max-w-xs">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChoiceField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unchosen: Story = { args: { required: true } };

export const Chosen: Story = { args: { value: "EFECTIVO" } };

export const WithNone: Story = { args: { label: "Motivo", options: ["DETERIORO", "PÉRDIDA"], noneLabel: "Sin motivo" } };

export const WithError: Story = { args: { required: true, error: "Elige una forma de pago." } };

export const WithNotice: Story = {
  args: { required: true, label: "Tipo de placa", notice: "El archivo no marca el tipo de placa. Elígelo antes de guardar." },
};

export const Disabled: Story = { args: { value: "EFECTIVO", disabled: true } };
