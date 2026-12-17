import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Label } from "./label";
import { RadioGroup, RadioGroupItem } from "./radio-group";

const meta = {
  title: "UI/RadioGroup",
  component: RadioGroup,
  args: { "aria-label": "Forma de entrega" },
  render: (args) => (
    <RadioGroup {...args}>
      {["Mostrador", "Domicilio"].map((option) => (
        <div key={option} className="flex items-center gap-3">
          <RadioGroupItem id={`story-${option}`} value={option} />
          <Label htmlFor={`story-${option}`}>{option}</Label>
        </div>
      ))}
    </RadioGroup>
  ),
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unchosen: Story = {};

export const Chosen: Story = { args: { defaultValue: "Mostrador" } };

export const Disabled: Story = { args: { defaultValue: "Mostrador", disabled: true } };
