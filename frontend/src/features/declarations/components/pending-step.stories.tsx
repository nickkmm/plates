import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { withForm } from "./story-form";
import { PendingStep } from "./pending-step";

const meta = {
  title: "Features/Declarations/PendingStep",
  component: PendingStep,
} satisfies Meta<typeof PendingStep>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { decorators: [withForm()] };
