import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { KeyboardHint } from "@/components/keyboard-hint";
import { FormSection } from "./form-section";

const meta = {
  title: "Features/Orders/FormSection",
  component: FormSection,
  args: { title: "Cliente", children: <p className="text-sm">Los campos de la sección.</p> },
} satisfies Meta<typeof FormSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithAside: Story = { args: { aside: <KeyboardHint keys="/" /> } };
