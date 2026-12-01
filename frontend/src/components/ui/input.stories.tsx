import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Input } from "./input";
import { Label } from "./label";

const meta = {
  title: "UI/Input",
  component: Input,
  args: { "aria-label": "Nombre", placeholder: "Nombre del cliente" },
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = { args: { disabled: true, defaultValue: "Bloqueado" } };

export const Invalid: Story = { args: { "aria-invalid": true, defaultValue: "abc" } };

export const WithLabel: Story = {
  args: { "aria-label": undefined },
  render: (args) => (
    <div className="flex max-w-xs flex-col gap-2">
      <Label htmlFor="customer-name">Nombre</Label>
      <Input {...args} id="customer-name" />
    </div>
  ),
};
