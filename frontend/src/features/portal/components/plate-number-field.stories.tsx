import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PlateNumberField } from "./plate-number-field";

const meta = {
  title: "Features/Portal/PlateNumberField",
  component: PlateNumberField,
  args: { id: "story", label: "Placa", value: "", plateType: "CARRO PARTICULAR", onChange: fn(), onBlur: fn() },
} satisfies Meta<typeof PlateNumberField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Typed: Story = { args: { value: "ABC123" } };

export const WithError: Story = { args: { error: "Escribe la placa." } };
