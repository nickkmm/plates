import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { filledValues, FORM_OPTIONS } from "./story-fixtures";
import { withForm } from "./story-form";
import { DataStep } from "./data-step";

const meta = {
  title: "Features/Declarations/DataStep",
  component: DataStep,
  args: { options: FORM_OPTIONS },
} satisfies Meta<typeof DataStep>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { decorators: [withForm()] };

export const Restored: Story = { decorators: [withForm({ values: filledValues() })] };

export const WithErrors: Story = { decorators: [withForm({ showErrors: true })] };
