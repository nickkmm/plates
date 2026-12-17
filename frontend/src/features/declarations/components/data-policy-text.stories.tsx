import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FORM_OPTIONS } from "./story-fixtures";
import { DataPolicyText } from "./data-policy-text";

const meta = {
  title: "Features/Declarations/DataPolicyText",
  component: DataPolicyText,
  args: { policy: FORM_OPTIONS.data_policy },
} satisfies Meta<typeof DataPolicyText>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
