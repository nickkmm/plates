import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SignatureStep } from "./signature-step";
import { withForm } from "./story-form";

const meta = {
  title: "Features/Declarations/SignatureStep",
  component: SignatureStep,
} satisfies Meta<typeof SignatureStep>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { decorators: [withForm()] };

export const Missing: Story = { decorators: [withForm({ check: "signature" })] };

export const Signed: Story = { decorators: [withForm({ signed: true })] };
