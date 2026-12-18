import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { TextField } from "./text-field";

const meta = {
  title: "Features/Orders/TextField",
  component: TextField,
  args: { id: "story-text", label: "N.º de pedido", value: "598", onChange: fn(), className: "max-w-xs" },
} satisfies Meta<typeof TextField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Required: Story = { args: { required: true } };

export const WithError: Story = { args: { required: true, value: "", error: "Escribe el número del pedido." } };

export const WithWarning: Story = {
  args: { warning: { id: "story-warning", node: <p id="story-warning" className="text-sm text-warning">Ya está en el pedido 598</p> } },
};

/** A stored value: it can be read and copied, not changed. */
export const WithNotice: Story = {
  args: { required: true, value: "", notice: "No pudimos leer el N.º de pedido. Escríbelo antes de guardar." },
};

export const Locked: Story = { args: { label: "Teléfono", value: "3001112233", readOnly: true } };

export const Disabled: Story = { args: { label: "Barrio", value: "", disabled: true } };
