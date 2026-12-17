import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { withForm } from "./story-form";
import { DataPolicyConsent } from "./data-policy-consent";

const meta = {
  title: "Features/Declarations/DataPolicyConsent",
  component: DataPolicyConsent,
} satisfies Meta<typeof DataPolicyConsent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unanswered: Story = { decorators: [withForm()] };

export const WithError: Story = { decorators: [withForm({ showErrors: true })] };
