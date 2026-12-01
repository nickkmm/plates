import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Label } from "./label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

const meta = {
  title: "UI/Select",
  component: Select,
  render: (args) => (
    <div className="flex max-w-xs flex-col gap-2">
      <Label htmlFor="payment-method">Forma de pago</Label>
      <Select {...args}>
        <SelectTrigger id="payment-method" className="w-48">
          <SelectValue placeholder="Elige una" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="EFECTIVO">EFECTIVO</SelectItem>
          <SelectItem value="TRANSFERENCIA">TRANSFERENCIA</SelectItem>
          <SelectItem value="CREDITO">CREDITO</SelectItem>
        </SelectContent>
      </Select>
    </div>
  ),
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithValue: Story = { args: { defaultValue: "TRANSFERENCIA" } };

export const Disabled: Story = { args: { disabled: true } };
