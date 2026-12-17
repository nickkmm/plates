import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { SelectControl } from "./select-control";

const meta = {
  title: "Features/Declarations/SelectControl",
  component: SelectControl,
  args: {
    id: "story-select",
    label: "Tipo de vehículo",
    options: ["CARRO PARTICULAR", "MOTO PARTICULAR"],
    value: "",
    onChange: fn(),
    onBlur: fn(),
  },
} satisfies Meta<typeof SelectControl>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unchosen: Story = {};

export const Chosen: Story = { args: { value: "CARRO PARTICULAR" } };

export const WithError: Story = { args: { error: "Elige el tipo de vehículo." } };
