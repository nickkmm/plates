import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { StepIndicator } from "./step-indicator";

const meta = {
  title: "Features/Declarations/StepIndicator",
  component: StepIndicator,
  args: { step: "data" },
} satisfies Meta<typeof StepIndicator>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Data: Story = {};

export const Vehicles: Story = { args: { step: "vehicles" } };

export const Photos: Story = { args: { step: "photos" } };

export const Signature: Story = { args: { step: "signature" } };

export const Confirmation: Story = { args: { step: "confirmation" } };
