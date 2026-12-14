import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Label } from "./label";
import { Switch } from "./switch";

const meta = {
  title: "UI/Switch",
  component: Switch,
  render: (args) => (
    <div className="flex items-center gap-3">
      <Switch id="story-switch" {...args} />
      <Label htmlFor="story-switch">Activo</Label>
    </div>
  ),
} satisfies Meta<typeof Switch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Off: Story = {};

export const On: Story = { args: { defaultChecked: true } };

export const Disabled: Story = { args: { defaultChecked: true, disabled: true } };

export const Invalid: Story = { args: { "aria-invalid": true } };
