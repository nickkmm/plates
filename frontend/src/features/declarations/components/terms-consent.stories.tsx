import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TermsConsent } from "./terms-consent";
import { withForm } from "./story-form";

const meta = {
  title: "Features/Declarations/TermsConsent",
  component: TermsConsent,
} satisfies Meta<typeof TermsConsent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unchecked: Story = { decorators: [withForm()] };

export const Missing: Story = { decorators: [withForm({ check: "signature" })] };

export const Accepted: Story = { decorators: [withForm({ signed: true })] };
