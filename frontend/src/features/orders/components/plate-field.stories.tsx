import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PlateField } from "./plate-field";

const meta = {
  title: "Features/Orders/PlateField",
  component: PlateField,
  args: {
    id: "story-plate", label: "Placa", value: "", onChange: fn(), onBlur: fn(),
    line: { line_type: "placa", plate_type: "MOTO PARTICULAR" },
  },
} satisfies Meta<typeof PlateField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const HalfTyped: Story = { args: { value: "KWD9" } };

export const Valid: Story = { args: { value: "KWD91G" } };

export const WithError: Story = {
  args: {
    value: "KWD9",
    error: "La placa 'KWD9' no tiene el formato de MOTO PARTICULAR: 3 letras y 2 números, con o sin 1 letra al final (ej. KWD91G o KWD91).",
  },
};

export const Sample: Story = { args: { value: "Muestra feria", line: { line_type: "muestra", plate_type: "MOTO PARTICULAR" } } };
