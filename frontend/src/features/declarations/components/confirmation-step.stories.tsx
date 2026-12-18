import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FORM_OPTIONS } from "./story-fixtures";
import { filledCard, filledValues } from "./story-fixtures";
import { ConfirmationStep } from "./confirmation-step";
import { withForm } from "./story-form";

const meta = {
  title: "Features/Declarations/ConfirmationStep",
  component: ConfirmationStep,
  args: { marketing: FORM_OPTIONS.marketing, sending: false },
} satisfies Meta<typeof ConfirmationStep>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Complete: Story = { decorators: [withForm({ values: filledValues([filledCard(), filledCard({ index: 1, plate_number: "KWD91G", vehicle_type: "MOTO PARTICULAR", plate_quantity: 1 })]), withPhotos: true, signed: true, platesLost: [1] })] };

export const Sending: Story = {
  args: { sending: true },
  decorators: [withForm({ values: filledValues([filledCard(), filledCard({ index: 1, plate_number: "KWD91G", vehicle_type: "MOTO PARTICULAR", plate_quantity: 1 })]), withPhotos: true, signed: true })],
};
