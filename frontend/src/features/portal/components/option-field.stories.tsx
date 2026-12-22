import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { OptionField } from "./option-field";

const meta = {
  title: "Features/Portal/OptionField",
  component: OptionField,
  args: {
    id: "story",
    legend: "Placas por carro",
    options: [
      { value: "1", label: "1 placa" },
      { value: "2", label: "2 placas" },
    ],
    value: "2",
    onChange: fn(),
    onBlur: fn(),
  },
  decorators: [(Story) => <div className="max-w-sm"><Story /></div>],
} satisfies Meta<typeof OptionField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithLegend: Story = {};

export const HiddenLegend: Story = { args: { legendHidden: true } };
