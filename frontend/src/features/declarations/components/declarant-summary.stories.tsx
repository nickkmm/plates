import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { filledValues, FORM_OPTIONS } from "./story-fixtures";
import { DeclarantSummary } from "./declarant-summary";
import { withForm } from "./story-form";

const meta = {
  title: "Features/Declarations/DeclarantSummary",
  component: DeclarantSummary,
  args: { marketing: FORM_OPTIONS.marketing },
} satisfies Meta<typeof DeclarantSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Filled: Story = { decorators: [withForm({ values: filledValues() })] };
