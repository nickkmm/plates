import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TextField } from "./text-field";

const meta = {
  title: "Features/Customers/TextField",
  component: TextField,
  args: { label: "Teléfono", defaultValue: "3001112233" },
  decorators: [
    (Story) => (
      <div className="max-w-xs">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TextField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = { args: { defaultValue: "" } };

export const WithError: Story = { args: { label: "Correo", defaultValue: "maria", error: "Escribe un correo válido, como nombre@empresa.com." } };

export const Disabled: Story = { args: { label: "Barrio", defaultValue: "", disabled: true } };
