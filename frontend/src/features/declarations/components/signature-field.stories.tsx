import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SignatureField } from "./signature-field";
import { withForm } from "./story-form";

const meta = {
  title: "Features/Declarations/SignatureField",
  component: SignatureField,
} satisfies Meta<typeof SignatureField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { decorators: [withForm()] };

export const Missing: Story = { decorators: [withForm({ check: "signature" })] };
