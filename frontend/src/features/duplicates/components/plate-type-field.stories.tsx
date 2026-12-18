import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { PlateTypeField } from "./plate-type-field";

const meta = {
  title: "Features/Duplicates/PlateTypeField",
  component: PlateTypeField,
  args: {
    id: "plate-type",
    options: ["CARRO PARTICULAR", "MOTO PARTICULAR"],
    value: "CARRO PARTICULAR",
    onChange: fn(),
    onBlur: fn(),
    disabled: false,
    triggerRef: fn(),
  },
  decorators: [(Story) => <div className="max-w-sm"><Story /></div>],
} satisfies Meta<typeof PlateTypeField>;

export default meta;
type Story = StoryObj<typeof meta>;
const dark = { globals: { theme: "dark" } };

export const Chosen: Story = {};
export const ChosenDark: Story = { ...Chosen, ...dark };

export const Failed: Story = { args: { value: "", error: "Elige el tipo de placa." } };
export const FailedDark: Story = { ...Failed, ...dark };

export const Disabled: Story = { args: { disabled: true } };
export const DisabledDark: Story = { ...Disabled, ...dark };
