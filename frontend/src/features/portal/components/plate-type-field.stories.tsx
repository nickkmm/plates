import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PlateTypeField } from "./plate-type-field";

const meta = {
  title: "Features/Portal/PlateTypeField",
  component: PlateTypeField,
  args: { id: "story-type", value: "", onChange: fn(), onBlur: fn() },
  decorators: [(Story) => <div className="max-w-sm"><Story /></div>],
} satisfies Meta<typeof PlateTypeField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Chosen: Story = { args: { value: "CARRO PARTICULAR" } };

export const WithError: Story = { args: { error: "Elige un tipo de placa de la lista." } };
