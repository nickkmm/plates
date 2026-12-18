import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { filledCard, filledValues } from "./story-fixtures";
import { PhotosStep } from "./photos-step";
import { withForm } from "./story-form";

const meta = {
  title: "Features/Declarations/PhotosStep",
  component: PhotosStep,
} satisfies Meta<typeof PhotosStep>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = { decorators: [withForm({ values: filledValues([filledCard(), filledCard({ index: 1, plate_number: "KWD91G", vehicle_type: "MOTO PARTICULAR", plate_quantity: 1 })]) })] };

export const Missing: Story = { decorators: [withForm({ values: filledValues([filledCard(), filledCard({ index: 1, plate_number: "KWD91G", vehicle_type: "MOTO PARTICULAR", plate_quantity: 1 })]), check: "photos" })] };

export const Filled: Story = { decorators: [withForm({ values: filledValues([filledCard(), filledCard({ index: 1, plate_number: "KWD91G", vehicle_type: "MOTO PARTICULAR", plate_quantity: 1 })]), withPhotos: true })] };

export const PlatesLost: Story = { decorators: [withForm({ values: filledValues([filledCard(), filledCard({ index: 1, plate_number: "KWD91G", vehicle_type: "MOTO PARTICULAR", plate_quantity: 1 })]), withPhotos: true, platesLost: [1] })] };
