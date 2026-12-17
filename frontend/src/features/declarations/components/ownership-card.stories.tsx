import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { filledCard, filledValues, FORM_OPTIONS } from "./story-fixtures";
import { withForm } from "./story-form";
import { OwnershipCard } from "./ownership-card";

const meta = {
  title: "Features/Declarations/OwnershipCard",
  component: OwnershipCard,
  args: { position: 0, rules: FORM_OPTIONS },
} satisfies Meta<typeof OwnershipCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Alone: Story = { decorators: [withForm()] };

export const Removable: Story = { args: { onRemove: fn() }, decorators: [withForm({ values: filledValues() })] };

export const WithErrors: Story = { decorators: [withForm({ showErrors: true })] };

export const WrongPlate: Story = {
  decorators: [withForm({ values: filledValues([filledCard({ plate_number: "AB12" })]) })],
};

export const Loss: Story = {
  decorators: [withForm({ values: filledValues([filledCard({ reason: "PÉRDIDA" })]) })],
};
